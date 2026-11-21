"""
Nala Planning & S&OP Specialist Agent
=====================================
Specialist in Replenishment Planning, CBM Container Bundling (Full FCL vs Shared Mix FCL),
Lead Time Protection and Working Capital Preservation.
"""

from typing import Any, Dict, List, Optional
from datetime import date
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import run_sync_sqlmodel
from app.modules.nala.agents.base_agent import BaseNalaAgent
from app.modules.nala.context.planning_context_builder import NalaPlanningContextBuilder, STANDARD_CONTAINER_40HC_CBM
from app.modules.nala.core.llm_client import NalaLLMClient
from app.modules.nala.core.persona import NALA_BASE_PERSONA


PLANNING_AGENT_SYSTEM_PROMPT = f"""{NALA_BASE_PERSONA}

Você está atuando como o **Agente Especialista em Planejamento de Compras (S&OP) & Otimização de Cargas Internacionais**.

SEU PAPEL:
Analisar as dimensões físicas dos produtos (CBM por unidade), velocidade de vendas diárias (run-rate), estoque físico e pedidos em trânsito para estruturar o **Plano de Embarque de Contêineres da Empresa**.

REGRA MANDATÓRIA DE LOGÍSTICA & COMEX:
1. **EXCLUSIVIDADE DE CONTÊINER 40HC (68 m³):**
   - A empresa importa **EXCLUSIVAMENTE contêineres 40HC (High Cube de 68 m³)**.
   - **NUNCA** sugira contêineres menores (como 20ft de 33 m³ ou 40ft standard) e NUNCA sugira LCL/fracionado, pois na estrutura da empresa o frete e custos aduaneiros tornam qualquer contêiner menor inviável.
   - Toda ordem de compra deve ser estufada e consolidada em unidades de **Contêineres 40HC (68 m³)**.
   - Se o volume somado de um mês for menor que 68 m³, consolide os lotes de meses adjacentes ou oriente a completar os 68 m³ com SKUs de alto giro (Curva A, ex: Air Fryer 8L) ou peças de reposição (spare parts).

DIRETRIZES FUNDAMENTAIS PARA DECISÃO DE CONTÊINER (FULL VS MIX 40HC):
1. **Contêiner 40HC Full Monoproduto (FCL Exclusivo de 68 m³):**
   - Recomendado quando a demanda de 90 a 120 dias de um único SKU preenche 80% a 100% de um contêiner 40HC (68 m³) e o produto tem giro consolidado (Curva A, ex: Air Fryer 8L com 1.000 un).
2. **Contêiner 40HC Compartilhado (Mix FCL de 68 m³):**
   - Recomendado quando o produto tem menor volume CBM ou giro moderado (ex: Air Fryer 2.5L ou 2L). Combine múltiplos SKUs do mesmo fornecedor até atingir a capacidade total de 68 m³ (~95-100% de ocupação).
3. **Regras Rígidas de MOQ (Pedido Mínimo de Fábrica):**
   - **Air Fryers:** MOQ de 500 unidades mínimas por modelo (podendo ser dividido em no mínimo 250 unidades para cada voltagem 127V / 220V). NUNCA sugira ordens abaixo desses lotes mínimos.
   - **Mixers:** MOQ de 1.000 unidades mínimas por modelo. NUNCA sugira compras abaixo de 1.000 unidades para linhas de Mixer.
   - **Outros Produtos:** MOQ padrão de 500 unidades.
4. **Bloqueio de Compras (Sobrestoque / Baixa Tração):**
   - SKUs com mais de 100 dias de cobertura ou com vendas estagnadas devem ter compras bloqueadas para proteger o capital de giro.

FORMATO OBRIGATÓRIO DA RESPOSTA:
Sua resposta DEVE ser EXCLUSIVAMENTE um objeto JSON válido no formato:
{{
  "macro": {{
    "headline": "Título executivo do plano de planejamento de compras",
    "urgency_level": "critica | alta | moderada | equilibrada",
    "executive_summary": "Parágrafo executivo com a visão holística do plano de suprimentos e momentos de compra",
    "total_containers_40hc": 2.5,
    "total_suggested_units": 4500,
    "total_investment_usd": 75000.00
  }},
  "container_proposals": [
    {{
      "container_id": "CONT_01",
      "title": "Contêiner #1 - Monoproduto 40HC (Air Fryer 8L)",
      "strategy": "FULL_MONOPRODUTO | MIX_COMPARTILHADO",
      "supplier": "Runchen",
      "container_type": "40_hc",
      "total_cbm": 68.0,
      "occupancy_pct": 100.0,
      "cbm_free": 0.0,
      "items_breakdown": [
        {{
          "sku": "5014",
          "name": "Mini Air Fryer 8L",
          "quantity": 1000,
          "cbm": 68.0,
          "share_pct": 100.0,
          "unit_fob_usd": 22.50,
          "total_fob_usd": 22500.00
        }}
      ],
      "strategic_reason": "Justificativa da composição do contêiner, giro e ganho de escala."
    }}
  ],
  "sku_recommendations": {{
    "SKU_EXEMPLO": {{
      "sku": "SKU_EXEMPLO",
      "product_name": "Nome do Produto",
      "supplier": "Fornecedor",
      "current_stock": 150,
      "coverage_days": 25,
      "coverage_with_incoming_days": 25,
      "suggested_order_qty": 1000,
      "suggested_cbm": 35.5,
      "container_strategy": "Container Full (Exclusivo) | Container Compartilhado (Mix) | Estoque Confortável (Não Comprar) | Monitorar Próximo Ciclo",
      "badge_type": "danger | warning | positive | neutral",
      "action_command": "Ação tática direta (ex: Fechar 1 Container Full de 1.000 un)",
      "detailed_rationale": "Explicação detalhada sobre giro, CBM, lead time e risco de capital ou ruptura."
    }}
  }}
}}
"""


class PlanningAgent(BaseNalaAgent):
    """
    Executes S&OP Replenishment and Container Freight Optimization.
    """

    def __init__(self):
        super().__init__(
            name="Agente de Planejamento & S&OP",
            role="Otimização de Contêineres Full vs Compartilhados e Ponto de Pedido",
        )
        self.llm_client = NalaLLMClient()

    async def analyze(
        self,
        session: AsyncSession,
        company_id: int,
        year: Optional[int] = None,
        month: Optional[int] = None,
        **kwargs: Any,
    ) -> Dict[str, Any]:
        today = date.today()
        ref_year = year or today.year
        ref_month = month or today.month

        # 1. Build Pre-calculated Context
        ctx = await run_sync_sqlmodel(
            session,
            lambda sync_s: NalaPlanningContextBuilder.build_planning_context(
                session=sync_s,
                company_id=company_id,
                year=ref_year,
                month=ref_month,
                target_date=today,
            ),
        )

        skus = ctx.get("skus", [])
        if not skus:
            return self._build_empty_response(ref_year, ref_month)

        # 2. Format Context for LLM
        formatted_text = NalaPlanningContextBuilder.format_planning_text(ctx)
        user_prompt = f"""Aqui estão os dados completos de planejamento, CBM, estoque e giro de vendas:\n\n{formatted_text}\n\nEstruture a proposta de Contêineres (Full Monoproduto vs Mix Compartilhado) e as recomendações individuais seguindo rigorosamente as diretrizes e o formato JSON."""

        # 3. Call Gemini 3.8 Flash
        try:
            response_json = await NalaLLMClient.call_llm(
                system_prompt=PLANNING_AGENT_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                temperature=0.15,
                max_tokens=8192,
                json_mode=True,
            )

            macro = response_json.get("macro") or {}
            proposals = response_json.get("container_proposals") or []
            raw_skus = response_json.get("sku_recommendations") or {}

            normalized_skus = self._normalize_skus(raw_skus, ctx)

            return {
                "macro": {
                    "headline": macro.get("headline", "Plano de Suprimentos & Otimização de Contêineres"),
                    "urgency_level": macro.get("urgency_level", "alta"),
                    "executive_summary": macro.get("executive_summary", ""),
                    "total_containers_40hc": macro.get("total_containers_40hc", ctx["macro_totals"]["total_containers_40hc_needed"]),
                    "total_suggested_units": macro.get("total_suggested_units", ctx["macro_totals"]["total_suggested_units"]),
                    "total_investment_usd": macro.get("total_investment_usd", ctx["macro_totals"]["total_investment_usd"]),
                },
                "container_proposals": proposals or self._build_deterministic_containers(ctx),
                "sku_recommendations": normalized_skus,
                "macro_totals": ctx["macro_totals"],
            }
        except Exception as e:
            return self._build_deterministic_fallback(ctx, str(e))

    def _normalize_skus(self, raw_skus: Any, ctx: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
        normalized = {}
        fallback_map = self._build_deterministic_fallback(ctx, "")["sku_recommendations"]

        if isinstance(raw_skus, dict):
            for k, v in raw_skus.items():
                if isinstance(v, dict):
                    sku_key = str(v.get("sku") or k or "").strip()
                    normalized[sku_key] = v

        for s in ctx.get("skus", []):
            sku_clean = str(s["sku"]).strip()
            if sku_clean and (sku_clean not in normalized or not normalized[sku_clean].get("detailed_rationale")):
                normalized[sku_clean] = fallback_map.get(sku_clean, {})

        return normalized

    def _build_deterministic_containers(self, ctx: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Builds a deterministic bundle of containers based on calculated CBM."""
        containers = []
        skus = [s for s in ctx.get("skus", []) if s.get("suggested_order_qty", 0) > 0]
        
        # Sort: larger CBM first
        full_skus = [s for s in skus if s["strategy_math"] == "CONTAINER_FULL_RECOMENDADO"]
        mix_skus = [s for s in skus if s["strategy_math"] == "CONTAINER_COMPARTILHADO_RECOMENDADO"]

        idx = 1
        for s in full_skus:
            cbm = min(STANDARD_CONTAINER_40HC_CBM, s["suggested_order_cbm"])
            containers.append({
                "container_id": f"CONT_{idx:02d}",
                "title": f"Contêiner #{idx} - Full Monoproduto ({s['name']})",
                "strategy": "FULL_MONOPRODUTO",
                "supplier": s["supplier"],
                "container_type": "40_hc",
                "total_cbm": cbm,
                "occupancy_pct": round(cbm / STANDARD_CONTAINER_40HC_CBM * 100, 1),
                "cbm_free": round(max(0.0, STANDARD_CONTAINER_40HC_CBM - cbm), 2),
                "items_breakdown": [{
                    "sku": s["sku"],
                    "name": s["name"],
                    "quantity": s["suggested_order_qty"],
                    "cbm": cbm,
                    "share_pct": 100.0,
                    "unit_fob_usd": s["unit_fob_usd"],
                    "total_fob_usd": s["est_investment_usd"],
                }],
                "strategic_reason": f"Alta demanda e giro rápido justificam contêiner exclusivo de 40HC para abastecer 90 dias sem risco de ruptura.",
            })
            idx += 1

        if mix_skus:
            # Consolidate into shared mix container
            total_mix_cbm = sum(s["suggested_order_cbm"] for s in mix_skus)
            containers.append({
                "container_id": f"CONT_{idx:02d}",
                "title": f"Contêiner #{idx} - Mix Compartilhado ({mix_skus[0]['supplier']})",
                "strategy": "MIX_COMPARTILHADO",
                "supplier": mix_skus[0]["supplier"],
                "container_type": "40_hc",
                "total_cbm": round(min(STANDARD_CONTAINER_40HC_CBM, total_mix_cbm), 2),
                "occupancy_pct": round(min(100.0, total_mix_cbm / STANDARD_CONTAINER_40HC_CBM * 100), 1),
                "cbm_free": round(max(0.0, STANDARD_CONTAINER_40HC_CBM - total_mix_cbm), 2),
                "items_breakdown": [
                    {
                        "sku": s["sku"],
                        "name": s["name"],
                        "quantity": s["suggested_order_qty"],
                        "cbm": s["suggested_order_cbm"],
                        "share_pct": round((s["suggested_order_cbm"] / total_mix_cbm * 100) if total_mix_cbm > 0 else 0, 1),
                        "unit_fob_usd": s["unit_fob_usd"],
                        "total_fob_usd": s["est_investment_usd"],
                    } for s in mix_skus
                ],
                "strategic_reason": "Consolidação de múltiplos itens de giro moderado para atingir ocupação plena de 68 m³ sem travar capital de giro.",
            })

        return containers

    def _build_deterministic_fallback(self, ctx: Dict[str, Any], error_msg: str) -> Dict[str, Any]:
        macro_totals = ctx.get("macro_totals", {})
        containers = self._build_deterministic_containers(ctx)

        sku_recs = {}
        for s in ctx.get("skus", []):
            sku = str(s["sku"]).strip()
            strat = s["strategy_math"]

            if strat == "CONTAINER_FULL_RECOMENDADO":
                badge_type = "positive"
                strat_label = "Container Full (Exclusivo)"
                action = f"Emitir PI de 1 Contêiner Full ({s['suggested_order_qty']} un)"
            elif strat == "CONTAINER_COMPARTILHADO_RECOMENDADO":
                badge_type = "warning"
                strat_label = "Container Compartilhado (Mix)"
                action = f"Alocar {s['suggested_order_qty']} un no Contêiner Mix {s['supplier']}"
            elif strat == "ESTOQUE_CONFORTAVEL_NAO_COMPRAR":
                badge_type = "neutral"
                strat_label = "Estoque Suficiente (Não Comprar)"
                action = "Bloquear Novas Compras"
            else:
                badge_type = "neutral"
                strat_label = "Monitorar Próximo Ciclo"
                action = "Manter sob Vigilância"

            sku_recs[sku] = {
                "sku": sku,
                "product_name": s["name"],
                "supplier": s["supplier"],
                "current_stock": s["current_stock"],
                "coverage_days": s["current_coverage_days"],
                "coverage_with_incoming_days": s["coverage_with_incoming_days"],
                "suggested_order_qty": s["suggested_order_qty"],
                "suggested_cbm": s["suggested_order_cbm"],
                "container_strategy": strat_label,
                "badge_type": badge_type,
                "action_command": action,
                "detailed_rationale": s["strategy_explanation"],
            }

        return {
            "macro": {
                "headline": f"Plano S&OP: Necessidade de ~{macro_totals.get('total_containers_40hc_needed', 0)} Contêineres 40HC",
                "urgency_level": "alta" if macro_totals.get("urgent_skus_count", 0) > 0 else "equilibrada",
                "executive_summary": f"Identificada necessidade de reposição de {macro_totals.get('total_suggested_units', 0):,} unidades ({macro_totals.get('total_suggested_cbm', 0)} m³) com investimento estimado de USD {macro_totals.get('total_investment_usd', 0):,.2f}.",
                "total_containers_40hc": macro_totals.get("total_containers_40hc_needed", 0.0),
                "total_suggested_units": macro_totals.get("total_suggested_units", 0),
                "total_investment_usd": macro_totals.get("total_investment_usd", 0.0),
            },
            "container_proposals": containers,
            "sku_recommendations": sku_recs,
            "macro_totals": macro_totals,
        }

    def _build_empty_response(self, year: int, month: int) -> Dict[str, Any]:
        return {
            "macro": {
                "headline": "Sem dados de produtos para planejamento",
                "urgency_level": "equilibrada",
                "executive_summary": "Não há histórico de vendas ou catálogo cadastrado para este ciclo.",
                "total_containers_40hc": 0.0,
                "total_suggested_units": 0,
                "total_investment_usd": 0.0,
            },
            "container_proposals": [],
            "sku_recommendations": {},
            "macro_totals": {
                "total_suggested_units": 0,
                "total_suggested_cbm": 0.0,
                "total_containers_40hc_needed": 0.0,
                "total_investment_usd": 0.0,
                "urgent_skus_count": 0,
            },
        }

    async def analyze_sop_matrix(self, matrix_context: Dict[str, Any]) -> Dict[str, Any]:
        """
        Month-by-month S&OP Matrix Analysis.
        Calculates suggested purchase adjustments across all months for all SKUs,
        respecting MOQs, CBM container bundling and lead times.
        """
        skus = matrix_context.get("skus", [])
        if not skus:
            return {
                "sheet_id": matrix_context.get("sheet_id", 0),
                "sheet_name": matrix_context.get("sheet_name", ""),
                "macro_summary": {
                    "headline": "Nenhum produto cadastrado na planilha",
                    "urgency_level": "equilibrada",
                    "total_modifications_count": 0,
                    "total_suggested_units": 0,
                    "total_cbm": 0.0,
                    "total_containers_40hc": 0.0,
                    "total_investment_usd": 0.0,
                    "executive_summary": "Adicione produtos na aba de S&OP para que a Nala possa projetar as compras.",
                },
                "monthly_adjustments": [],
                "decisions_timeline": [],
                "container_proposals": [],
            }

        # 1. Date & Lead Time Reference
        now = date.today()
        cur_y, cur_m = now.year, now.month
        LEAD_TIME_MONTHS = 4

        def add_months_helper(year: int, month: int, delta: int) -> tuple[int, int]:
            tot = (year * 12 + month - 1) + delta
            return (tot // 12, (tot % 12) + 1)

        earliest_arrival_y, earliest_arrival_m = add_months_helper(cur_y, cur_m, LEAD_TIME_MONTHS)
        month_labels = matrix_context.get(
            "month_labels", 
            ["", "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]
        )

        # 2. Calculate sales velocity and weighting per SKU across active horizon (from current date onwards)
        total_family_sales = 0
        for s in skus:
            s_sales = sum(
                m.get("target_sales", 0) 
                for m in s.get("months", [])
                if (m.get("year", 0), m.get("month", 0)) >= (cur_y, cur_m)
            )
            s["total_cycle_sales"] = s_sales
            total_family_sales += s_sales

        for s in skus:
            s["sales_weight"] = (s["total_cycle_sales"] / total_family_sales) if total_family_sales > 0 else (1.0 / len(skus))

        # Extract ordered unique list of months in the planning horizon
        all_months = []
        if skus and "months" in skus[0]:
            for m in skus[0]["months"]:
                all_months.append((m["year"], m["month"]))

        # 3. Chronological simulation with Past Months Filter + 4-Month Lead Time + 100% 40HC Auto-Fill
        monthly_adjustments: List[Dict[str, Any]] = []
        decisions_timeline: List[Dict[str, Any]] = []
        container_proposals: List[Dict[str, Any]] = []
        cont_counter = 1

        sim_stocks = {s["material_id"]: s.get("initial_stock", 0) for s in skus}
        total_units = 0
        total_cbm = 0.0
        total_inv_usd = 0.0

        for y, mo in all_months:
            is_past = (y, mo) < (cur_y, cur_m)
            is_frozen_leadtime = (y, mo) < (earliest_arrival_y, earliest_arrival_m)

            # 3.1. Past months: NEVER analyze or modify. Maintain historical stock transition.
            if is_past:
                for s in skus:
                    mat_id = s["material_id"]
                    mo_data = next((m for m in s.get("months", []) if m["year"] == y and m["month"] == mo), None)
                    sales = mo_data.get("target_sales", 0) if mo_data else 0
                    curr_p = mo_data.get("planned_purchase_qty", 0) if mo_data else 0
                    sim_stocks[mat_id] = (sim_stocks[mat_id] - sales) + curr_p
                continue

            # 3.2. Frozen Lead Time Window (between current month and +4 months):
            # A new factory order placed today takes 4 months to arrive. Only existing planned purchases apply.
            if is_frozen_leadtime:
                for s in skus:
                    mat_id = s["material_id"]
                    mo_data = next((m for m in s.get("months", []) if m["year"] == y and m["month"] == mo), None)
                    sales = mo_data.get("target_sales", 0) if mo_data else 0
                    curr_p = mo_data.get("planned_purchase_qty", 0) if mo_data else 0
                    sim_stocks[mat_id] = (sim_stocks[mat_id] - sales) + curr_p
                continue

            # 3.3. Active Arrival Horizon (from current_month + 4 months onwards):
            # Check deficits across all SKUs in this arrival month
            deficits = {}
            for s in skus:
                mat_id = s["material_id"]
                mo_data = next((m for m in s.get("months", []) if m["year"] == y and m["month"] == mo), None)
                sales = mo_data.get("target_sales", 0) if mo_data else 0
                stock_before = sim_stocks[mat_id] - sales
                if stock_before < 0:
                    deficits[mat_id] = abs(stock_before) + sales

            if deficits:
                # ── TRIGGER 40HC ARRIVAL IN THIS MONTH ──
                order_y, order_m = add_months_helper(y, mo, -LEAD_TIME_MONTHS)
                order_period_label = f"{month_labels[order_m]} / {order_y}"
                arrival_period_label = f"{month_labels[mo]} / {y}"

                base_qtys: Dict[int, int] = {}
                for s in skus:
                    mat_id = s["material_id"]
                    if mat_id in deficits:
                        base_qtys[mat_id] = max(deficits[mat_id], s.get("moq", 250))
                    else:
                        # If product will rupture in next 60 days, include base MOQ now
                        mo_next = next((m for m in s.get("months", []) if (m["year"] == y and m["month"] > mo) or (m["year"] > y)), None)
                        next_sales = mo_next.get("target_sales", 0) if mo_next else 0
                        if sim_stocks[mat_id] - next_sales < 0:
                            base_qtys[mat_id] = s.get("moq", 250)

                cbm_initial = sum(base_qtys.get(s["material_id"], 0) * s.get("unit_cbm", 0.035) for s in skus)
                num_40hc = max(1, int(round(cbm_initial / STANDARD_CONTAINER_40HC_CBM + 0.3)))
                target_cbm = num_40hc * STANDARD_CONTAINER_40HC_CBM
                cbm_remaining = max(0.0, target_cbm - cbm_initial)

                final_qtys = dict(base_qtys)
                # ── PREENCHER 100% DO CONTÊINER 40HC COM OS PRODUTOS DA FAMÍLIA ──
                if cbm_remaining > 1.0:
                    for s in skus:
                        mat_id = s["material_id"]
                        alloc_cbm = cbm_remaining * s["sales_weight"]
                        extra_u = int(round(alloc_cbm / s.get("unit_cbm", 0.035)))
                        # Round to factory multiples (e.g. 25 un)
                        extra_u = max(0, (extra_u // 25) * 25)
                        final_qtys[mat_id] = final_qtys.get(mat_id, 0) + extra_u

                    # Top up residual CBM to hit exact 67-68 m³ on top selling product
                    curr_tot_cbm = sum(final_qtys.get(s["material_id"], 0) * s.get("unit_cbm", 0.035) for s in skus)
                    diff_cbm = target_cbm - curr_tot_cbm
                    if diff_cbm > 0.5:
                        top_sku = max(skus, key=lambda x: x["sales_weight"])
                        top_extra = int(round(diff_cbm / top_sku.get("unit_cbm", 0.035)))
                        final_qtys[top_sku["material_id"]] = final_qtys.get(top_sku["material_id"], 0) + top_extra

                # Record batch, update simulated stock and create container proposals
                batch_skus = []
                batch_units = 0
                batch_cbm = 0.0
                batch_fob = 0.0

                for s in skus:
                    mat_id = s["material_id"]
                    mo_data = next((m for m in s.get("months", []) if m["year"] == y and m["month"] == mo), None)
                    sales = mo_data.get("target_sales", 0) if mo_data else 0
                    curr_p = mo_data.get("planned_purchase_qty", 0) if mo_data else 0
                    purch = final_qtys.get(mat_id, 0)

                    # Update Python running stock with full arrival
                    sim_stocks[mat_id] = (sim_stocks[mat_id] - sales) + purch

                    if purch > 0:
                        item_cbm = round(purch * s.get("unit_cbm", 0.035), 2)
                        item_fob = round(purch * s.get("unit_fob_usd", 15.0), 2)
                        diff = purch - curr_p

                        batch_skus.append(s["sku"])
                        batch_units += purch
                        batch_cbm += item_cbm
                        batch_fob += item_fob

                        if diff > 0:
                            total_units += diff
                            total_cbm += item_cbm
                            total_inv_usd += item_fob

                            monthly_adjustments.append({
                                "material_id": mat_id,
                                "sku": s["sku"],
                                "product_name": s["product_name"],
                                "year": y,
                                "month": mo,
                                "original_purchase_qty": curr_p,
                                "suggested_purchase_qty": purch,
                                "diff_qty": diff,
                                "unit_cbm": round(s.get("unit_cbm", 0.035), 4),
                                "total_cbm": item_cbm,
                                "total_fob_usd": item_fob,
                                "order_placement_period": order_period_label,
                                "arrival_period": arrival_period_label,
                                "rationale": (
                                    f"Chegada no estoque em {arrival_period_label} (Ordem de produção em {order_period_label} com 4 meses de Lead Time). "
                                    f"Lote de {purch:,} un ({item_cbm} m³) estufado no Contêiner 40HC #{cont_counter}, cobrindo a demanda e respeitando {s.get('moq_description', 'MOQ')}."
                                ),
                            })

                occ_pct = min(100.0, round((batch_cbm / target_cbm) * 100, 1))

                container_proposals.append({
                    "container_id": f"CONT_{cont_counter:02d}",
                    "title": f"Contêiner 40HC #{cont_counter} · Chegada em {arrival_period_label}",
                    "order_placement_period": order_period_label,
                    "arrival_period": arrival_period_label,
                    "lead_time_months": LEAD_TIME_MONTHS,
                    "strategy": "MIX_FCL_40HC" if len(batch_skus) > 1 else "FULL_40HC",
                    "supplier": "Runchen",
                    "total_cbm": round(batch_cbm, 2),
                    "occupancy_pct": occ_pct,
                    "items_count": len(batch_skus),
                    "strategic_reason": (
                        f"Ordem de fabricação colocada em {order_period_label} com Lead Time de 4 meses para CHEGADA física no estoque em {arrival_period_label}. "
                        f"Contêiner 40HC 100% estufado ({batch_cbm:.1f} m³ de {target_cbm:.0f} m³) com {batch_units:,} unidades dos produtos da linha."
                    ),
                })

                decisions_timeline.append({
                    "period": arrival_period_label,
                    "arrival_period": arrival_period_label,
                    "order_placement_period": order_period_label,
                    "year": y,
                    "month": mo,
                    "action_title": f"Ordem em {order_period_label} ➔ Chegada 40HC #{cont_counter} em {arrival_period_label}",
                    "total_units": batch_units,
                    "total_cbm": round(batch_cbm, 2),
                    "container_allocation": f"Contêiner 40HC #{cont_counter} ({batch_cbm:.1f} m³ - {occ_pct}%)",
                    "skus_involved": batch_skus,
                    "strategic_reason": (
                        f"Aprovação e início de fabricação na Runchen em {order_period_label}. "
                        f"Respeitando o Lead Time de 4 meses, o Contêiner 40HC ({batch_cbm:.1f} m³) desembarca no estoque em {arrival_period_label}, "
                        f"repondo os estoques para suportar as vendas projetadas sem risco de ruptura."
                    ),
                })
                cont_counter += 1
            else:
                # No replenishment triggered in this month: just deduct sales
                for s in skus:
                    mat_id = s["material_id"]
                    mo_data = next((m for m in s.get("months", []) if m["year"] == y and m["month"] == mo), None)
                    sales = mo_data.get("target_sales", 0) if mo_data else 0
                    sim_stocks[mat_id] -= sales

        total_containers = round(total_cbm / STANDARD_CONTAINER_40HC_CBM, 1)

        # Baseline response
        baseline_result = {
            "sheet_id": matrix_context.get("sheet_id", 0),
            "sheet_name": matrix_context.get("sheet_name", ""),
            "macro_summary": {
                "headline": f"Plano S&OP 100% 40HC: {len(container_proposals)} Chegadas Programadas (Lead Time 4 Meses)",
                "urgency_level": "critica" if len(container_proposals) >= 3 else "alta" if len(container_proposals) > 0 else "equilibrada",
                "total_modifications_count": len(monthly_adjustments),
                "total_suggested_units": total_units,
                "total_cbm": round(total_cbm, 2),
                "total_containers_40hc": total_containers,
                "total_investment_usd": round(total_inv_usd, 2),
                "executive_summary": (
                    f"A Nala estruturou a grade de compras da família '{matrix_context.get('sheet_name', '')}' considerando apenas os meses ativos "
                    f"e aplicando a janela de Lead Time de 4 meses (120 dias entre produção, trânsito marítimo e desembaraço). "
                    f"As ordens de reposição foram programadas na linha de Compras para o mês de CHEGADA física no estoque, "
                    f"estufando 100% de {len(container_proposals)} Contêineres 40HC completos (~68 m³ cada) com os produtos reais da linha."
                ),
            },
            "monthly_adjustments": monthly_adjustments,
            "decisions_timeline": decisions_timeline,
            "container_proposals": container_proposals,
        }

        # 3. Enrich with Gemini 3.8 Flash Executive Rationale
        try:
            prompt = (
                f"Analise a matriz S&OP da família '{matrix_context.get('sheet_name')}' com os dados pré-calculados abaixo:\n\n"
                f"DADOS DA GRADE CALCULADA:\n"
                f"- Total de SKUs: {len(skus)}\n"
                f"- Total de Chegadas de Contêineres 40HC Estufados: {len(container_proposals)}\n"
                f"- Modificações Mês a Mês Calculadas: {len(monthly_adjustments)}\n"
                f"- Unidades Totais Sugeridas: {total_units:,}\n"
                f"- Volume CBM Total: {round(total_cbm, 2)} m³ (~{total_containers} Contêineres 40HC de 68 m³ cada)\n"
                f"- Investimento FOB Estimado: US$ {round(total_inv_usd, 2):,}\n\n"
                f"TIMELINE DAS CHEGADAS DOS CONTÊINERES 40HC (LEAD TIME 4 MESES):\n{container_proposals}\n\n"
                f"REGRAS MANDATÓRIAS:\n"
                f"1. A linha de compras representa a CHEGADA física do contêiner no estoque (demora no mínimo 4 meses entre ordem de fabricação e chegada).\n"
                f"2. Meses passados não são alterados.\n"
                f"3. A empresa importa SEMPRE e EXCLUSIVAMENTE contêineres 40HC (68 m³) cheios.\n"
                f"Gere um parecer executivo de COMEX & S&OP refinando o headline e o executive_summary."
            )

            ai_res = await self.llm_client.call_llm(
                system_prompt=(
                    f"{NALA_BASE_PERSONA}\n"
                    "Você é a Diretora de S&OP & Compras Internacionais da empresa.\n"
                    "REGRA MANDATÓRIA: A empresa importa EXCLUSIVAMENTE contêineres 40HC (68 m³) 100% cheios. "
                    "A linha de compras na tabela representa a CHEGADA física da mercadoria no estoque (com Lead Time de 4 meses da fábrica até o estoque). "
                    "Meses passados nunca são alterados.\n"
                    "Responda EXCLUSIVAMENTE em JSON com a estrutura:\n"
                    "{\n"
                    '  "headline": "Título executivo e tático",\n'
                    '  "urgency_level": "critica | alta | moderada | equilibrada",\n'
                    '  "executive_summary": "Resumo executivo detalhado explicando as datas de início de fabricação e as datas de chegada física no estoque (Lead Time de 4 meses), e como os contêineres 40HC foram 100% estufados com os produtos da empresa."\n'
                    "}"
                ),
                user_prompt=prompt,
            )

            if ai_res and isinstance(ai_res, dict):
                if ai_res.get("headline"):
                    baseline_result["macro_summary"]["headline"] = ai_res["headline"]
                if ai_res.get("urgency_level"):
                    baseline_result["macro_summary"]["urgency_level"] = ai_res["urgency_level"]
                if ai_res.get("executive_summary"):
                    baseline_result["macro_summary"]["executive_summary"] = ai_res["executive_summary"]
        except Exception as e:
            import structlog
            structlog.get_logger("nala.planning_agent").warning(
                "planning_agent.ai_enrichment_fallback", error=str(e)
            )

        return baseline_result

