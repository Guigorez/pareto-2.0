"""
Nala Planning Context Builder
=============================
Extracts SKU physical dimensions, master carton CBM from /compras/catalogo,
and correlates with real sales run-rate and stock to pre-calculate Container Full vs Mix viability.
Follows the zero-math rule for LLMs.
"""

from datetime import date
from typing import Any, Dict, List, Optional
from sqlmodel import Session, select

from app.modules.purchase.models import PurchaseItem, ImportOperation, PurchaseOrder
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.guilhermina.context.luneta_context_builder import LunetaContextBuilder


STANDARD_CONTAINER_40HC_CBM = 68.0
STANDARD_CONTAINER_20DRY_CBM = 33.0


class NalaPlanningContextBuilder:
    """
    Builds the S&OP supply chain planning context for Nala AI.
    """

    @classmethod
    def build_planning_context(
        cls,
        session: Session,
        company_id: int,
        year: Optional[int] = None,
        month: Optional[int] = None,
        target_date: Optional[date] = None,
    ) -> Dict[str, Any]:
        ref_date = target_date or date.today()
        ref_year = year or ref_date.year
        ref_month = month or ref_date.month

        # 1. Fetch Sales and Stock Context from Luneta builder (Pre-calculated run-rates)
        luneta_ctx = LunetaContextBuilder.build_context(
            session=session,
            year=ref_year,
            month=ref_month,
            company_id=company_id,
            target_date=ref_date,
        )

        luneta_skus_map = {
            str(s["sku"]).strip(): s for s in luneta_ctx.get("skus", []) if s.get("sku")
        }

        # 2. Fetch Catalog Items from Purchase (CBM, carton specs, FOB, supplier)
        stmt_catalog = (
            select(PurchaseItem)
            .where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.order_id == None,  # noqa: E711
                PurchaseItem.operation_id == None,  # noqa: E711
            )
        )
        catalog_items = session.exec(stmt_catalog).all()

        # Also fallback to operation items if catalog is empty or has missing CBMs
        stmt_op_items = (
            select(PurchaseItem)
            .where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.carton_cbm > 0,
            )
        )
        op_items = session.exec(stmt_op_items).all()

        # Build SKU -> Specs map
        specs_by_sku: Dict[str, Dict[str, Any]] = {}

        def register_spec(it: PurchaseItem):
            sku_key = (it.product_sku or it.product_code or "").strip()
            name_key = (it.product_name or "").strip()
            
            cbm_carton = it.carton_cbm or 0.0
            qty_ctn = it.quantity_per_carton or 1
            unit_cbm = (cbm_carton / qty_ctn) if (cbm_carton > 0 and qty_ctn > 0) else 0.0
            
            spec_data = {
                "sku": sku_key,
                "product_name": it.product_name,
                "supplier": it.supplier or it.exporter or "Fábrica Principal",
                "carton_cbm": cbm_carton,
                "quantity_per_carton": qty_ctn,
                "unit_cbm": unit_cbm,
                "unit_fob_usd": it.unit_fob or 0.0,
                "gross_weight_kg": it.carton_gross_weight or 0.0,
                "ncm": it.ncm_code,
            }
            if sku_key and (sku_key not in specs_by_sku or specs_by_sku[sku_key]["unit_cbm"] == 0):
                specs_by_sku[sku_key] = spec_data
            if name_key and (name_key not in specs_by_sku or specs_by_sku[name_key]["unit_cbm"] == 0):
                specs_by_sku[name_key] = spec_data

        for it in op_items:
            register_spec(it)
        for it in catalog_items:
            register_spec(it)

        # 3. Consolidate S&OP Planning Profile for each SKU
        planning_skus: List[Dict[str, Any]] = []
        suppliers_set = set()

        for sku_str, s_data in luneta_skus_map.items():
            stock = s_data.get("stock", {})
            inc = s_data.get("incoming_purchases", {})
            name = s_data.get("name", sku_str)

            # Match spec
            spec = specs_by_sku.get(sku_str) or specs_by_sku.get(name) or {}
            
            unit_cbm = spec.get("unit_cbm", 0.0)
            if unit_cbm <= 0:
                # Intelligent heuristic fallback based on product category/name
                if "8l" in name.lower() or "8 litros" in name.lower():
                    unit_cbm = 0.068
                elif "4.5l" in name.lower() or "4,5l" in name.lower():
                    unit_cbm = 0.033
                elif "2.5l" in name.lower() or "2,5l" in name.lower():
                    unit_cbm = 0.021
                elif "2l" in name.lower() or "2 litros" in name.lower():
                    unit_cbm = 0.016
                else:
                    unit_cbm = 0.035

            supplier = spec.get("supplier") or "Runchen"
            suppliers_set.add(supplier)

            # MOQ Logic (Pedido Mínimo de Fábrica)
            name_lower = name.lower()
            if "mixer" in name_lower:
                moq_sku = 1000
                moq_description = "MOQ de 1.000 un (Padrão de Fábrica para Mixer)"
            elif "air fryer" in name_lower or "fritadeira" in name_lower:
                moq_sku = 250  # 250 un por voltagem (500 un no modelo consolidado)
                moq_description = "MOQ de 250 un por voltagem (500 un por modelo Air Fryer)"
            else:
                moq_sku = 500
                moq_description = "MOQ padrão de 500 un"

            # Physical capacity for 1 Full 40HC container
            full_40hc_units = int(STANDARD_CONTAINER_40HC_CBM / unit_cbm) if unit_cbm > 0 else 0

            # Demand and run-rate metrics
            curr_stock = stock.get("available", 0)
            daily_rr = stock.get("daily_run_rate", 0.0)
            coverage_days = stock.get("coverage_days", 999)
            incoming_units = inc.get("total_incoming_qty", 0)
            
            # Coverage considering incoming pipeline
            effective_stock = curr_stock + incoming_units
            coverage_with_incoming = (effective_stock / daily_rr) if daily_rr > 0 else 999

            # Recommended replenishment for 90 days lead time
            target_demand_90d = round(daily_rr * 90)
            raw_needed_qty = max(0, target_demand_90d - effective_stock)

            # Apply MOQ constraint
            if raw_needed_qty > 0 and coverage_with_incoming < 60:
                needed_order_qty = max(raw_needed_qty, moq_sku)
            elif raw_needed_qty > 0 and coverage_with_incoming >= 60 and raw_needed_qty < moq_sku:
                # Do not trigger small order below MOQ if coverage is still >= 60 days
                needed_order_qty = 0
            else:
                needed_order_qty = raw_needed_qty

            needed_cbm = round(needed_order_qty * unit_cbm, 2)
            cbm_share_of_40hc = round((needed_cbm / STANDARD_CONTAINER_40HC_CBM * 100), 1)

            # Mathematical assessment: Full Container vs Shared Container
            if coverage_with_incoming < 45 and needed_cbm >= 54.0:
                # Can fill >= 80% of a 40HC container on its own
                container_strategy_math = "CONTAINER_FULL_RECOMENDADO"
                strategy_explanation = f"Volume de {needed_order_qty} un ({needed_cbm} m³) atende ao MOQ ({moq_sku} un) e preenche {cbm_share_of_40hc}% de um contêiner 40HC. Recomendado fechar 1 contêiner exclusivo (FCL Monoproduto) para maximizar escala."
            elif coverage_with_incoming < 60 and needed_order_qty > 0:
                container_strategy_math = "CONTAINER_COMPARTILHADO_RECOMENDADO"
                strategy_explanation = f"Volume ajustado para {needed_order_qty} un ({needed_cbm} m³) para cumprir o {moq_description}. Ocupa {cbm_share_of_40hc}% de um 40HC e deve ser consolidado em contêiner compartilhado (Mix FCL) com outros produtos da {supplier}."
            elif coverage_with_incoming >= 90:
                container_strategy_math = "ESTOQUE_CONFORTAVEL_NAO_COMPRAR"
                strategy_explanation = f"Estoque atual + pedidos em trânsito cobrem {int(coverage_with_incoming)} dias. Compra desnecessária no momento para preservar fluxo de caixa."
            else:
                container_strategy_math = "MONITORAR_PROXIMO_CICLO"
                strategy_explanation = f"Cobertura de {int(coverage_with_incoming)} dias em nível estável. Manter sob vigilância para atingir o lote mínimo de {moq_sku} un no próximo ciclo."

            unit_fob = spec.get("unit_fob_usd") or 15.0
            est_investment_usd = round(needed_order_qty * unit_fob, 2)

            planning_skus.append({
                "sku": sku_str,
                "name": name,
                "supplier": supplier,
                "moq": moq_sku,
                "moq_description": moq_description,
                "unit_cbm": round(unit_cbm, 4),
                "full_40hc_capacity_units": full_40hc_units,
                "current_stock": curr_stock,
                "daily_run_rate": round(daily_rr, 2),
                "current_coverage_days": coverage_days,
                "incoming_units": incoming_units,
                "coverage_with_incoming_days": int(coverage_with_incoming),
                "target_demand_90d": target_demand_90d,
                "suggested_order_qty": needed_order_qty,
                "suggested_order_cbm": needed_cbm,
                "cbm_share_of_40hc_pct": cbm_share_of_40hc,
                "unit_fob_usd": unit_fob,
                "est_investment_usd": est_investment_usd,
                "strategy_math": container_strategy_math,
                "strategy_explanation": strategy_explanation,
            })

        # Calculate totals
        total_suggested_qty = sum(s["suggested_order_qty"] for s in planning_skus)
        total_suggested_cbm = round(sum(s["suggested_order_cbm"] for s in planning_skus), 2)
        total_est_containers_40hc = round(total_suggested_cbm / STANDARD_CONTAINER_40HC_CBM, 1)
        total_investment_usd = round(sum(s["est_investment_usd"] for s in planning_skus), 2)

        return {
            "metadata": {
                "period": f"{ref_year:04d}-{ref_month:02d}",
                "company_id": company_id,
                "total_skus_evaluated": len(planning_skus),
                "suppliers_detected": list(suppliers_set),
            },
            "macro_totals": {
                "total_suggested_units": total_suggested_qty,
                "total_suggested_cbm": total_suggested_cbm,
                "total_containers_40hc_needed": total_est_containers_40hc,
                "total_investment_usd": total_investment_usd,
                "urgent_skus_count": sum(1 for s in planning_skus if s["strategy_math"] in ["CONTAINER_FULL_RECOMENDADO", "CONTAINER_COMPARTILHADO_RECOMENDADO"]),
            },
            "skus": planning_skus,
        }

    @classmethod
    def format_planning_text(cls, ctx: Dict[str, Any]) -> str:
        """
        Formats planning data into markdown for Gemini 3.7 Flash.
        """
        meta = ctx.get("metadata", {})
        macro = ctx.get("macro_totals", {})
        skus = ctx.get("skus", [])

        lines = [
            f"# CONTEXTO DE S&OP E PLANEJAMENTO DE COMPRAS ({meta.get('period')})",
            f"- Total de SKUs Analisados: {meta.get('total_skus_evaluated')} | Fornecedores: {', '.join(meta.get('suppliers_detected', []))}",
            f"- Demanda Total Projetada de Reposição: {macro.get('total_suggested_units'):,} un ({macro.get('total_suggested_cbm')} m³)",
            f"- Necessidade Estimada de Carga: ~{macro.get('total_containers_40hc_needed')} contêineres 40HC (68 m³ cada)",
            f"- Investimento Estimado FOB: USD {macro.get('total_investment_usd'):,.2f}",
            "",
            "## DETALHAMENTO DE CBM, RUN-RATE E CAPACIDADE POR SKU:",
        ]

        for s in skus:
            lines.append(
                f"- SKU [{s['sku']}] {s['name']} (Fábrica: {s['supplier']}):\n"
                f"  * CBM Unitário: {s['unit_cbm']} m³ | 1 Container 40HC Full Monoproduto comportaria: {s['full_40hc_capacity_units']} un\n"
                f"  * Estoque: {s['current_stock']} un | Vendas/dia: {s['daily_run_rate']} un | Cobertura Atual: {s['current_coverage_days']} dias\n"
                f"  * Pedidos em Trânsito: {s['incoming_units']} un | Cobertura com Trânsito: {s['coverage_with_incoming_days']} dias\n"
                f"  * Sugestão de Compra 90d: {s['suggested_order_qty']} un ({s['suggested_order_cbm']} m³ = {s['cbm_share_of_40hc_pct']}% de um 40HC)\n"
                f"  * Custo Estimado: USD {s['est_investment_usd']:,.2f} (FOB USD {s['unit_fob_usd']:.2f}/un)\n"
                f"  * Indicação Prévia: {s['strategy_math']} ({s['strategy_explanation']})\n"
            )

        return "\n".join(lines)
