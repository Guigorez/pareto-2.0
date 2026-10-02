"""
Purchase Context Builder
========================
Pre-calculates and aggregates all procurement data (Operations, Containers, CBM Occupancy, FOB/CIF, Taxes, and Timelines).
Follows the zero-math rule for LLMs.
"""

from datetime import datetime
from typing import Any, Dict
from sqlmodel import Session, select

from app.core.time import utcnow

from app.modules.purchase.models import (
    ImportOperation,
    PurchaseOrder,
    PurchaseItem,
    NcmTax,
)


CONTAINER_STANDARD_CAPACITY_CBM = {
    "20_dry": 33.0,
    "40_dry": 67.0,
    "40_hc": 68.0,
    "lcl": 15.0,
}


class PurchaseContextBuilder:
    """
    Extracts and pre-calculates procurement context from the database for Nala AI.
    """

    @classmethod
    def build_operation_context(
        cls,
        session: Session,
        operation_id: int,
        company_id: int,
    ) -> Dict[str, Any]:
        """
        Builds rich analytics for a specific import operation (processo de importação).
        """
        stmt = (
            select(ImportOperation)
            .where(
                ImportOperation.id == operation_id,
                ImportOperation.company_id == company_id,
            )
        )
        op = session.exec(stmt).first()
        if not op:
            return {}

        # Fetch Containers
        stmt_containers = select(PurchaseOrder).where(PurchaseOrder.operation_id == op.id)
        containers = session.exec(stmt_containers).all()

        # Fetch Items
        stmt_items = select(PurchaseItem).where(PurchaseItem.operation_id == op.id)
        items = session.exec(stmt_items).all()

        # Fetch NCM tax mapping
        ncm_set = {item.ncm_code for item in items if item.ncm_code}
        ncm_taxes_map = {}
        if ncm_set:
            stmt_ncm = select(NcmTax).where(
                NcmTax.company_id == op.company_id,
                NcmTax.ncm_code.in_(list(ncm_set)),
            )
            ncm_rows = session.exec(stmt_ncm).all()
            for row in ncm_rows:
                ncm_taxes_map[row.ncm_code] = {
                    "ii_rate": row.ii_rate,
                    "ipi_rate": row.ipi_rate,
                    "pis_rate": row.pis_rate,
                    "cofins_rate": row.cofins_rate,
                    "icms_rate": row.icms_rate,
                    "description": row.description,
                }

        # Calculate totals
        total_fob_usd = sum(item.total_fob for item in items)
        total_qty = sum(item.quantity for item in items)
        total_cbm = sum((item.carton_cbm or 0.0) * (item.carton_quantity or 0) for item in items)
        total_gross_weight = sum((item.carton_gross_weight or 0.0) * (item.carton_quantity or 0) for item in items)

        # Exchange rate and BRL conversions
        exchange_rate = op.exchange_rate or 5.0
        total_fob_brl = total_fob_usd * exchange_rate

        # Standard container capacity check
        container_type = op.container_type or "40_hc"
        container_cap_cbm = op.cbm_base or CONTAINER_STANDARD_CAPACITY_CBM.get(container_type, 68.0)
        cbm_occupancy_pct = (total_cbm / container_cap_cbm * 100) if container_cap_cbm > 0 else 0.0

        # Timeline assessment
        now = utcnow()
        timeline_phases = [
            {"phase": "Planejamento", "date": op.date_planning, "done": bool(op.date_planning and op.date_planning <= now)},
            {"phase": "Negociação", "date": op.date_negociacao, "done": bool(op.date_negociacao and op.date_negociacao <= now)},
            {"phase": "Fabricação", "date": op.date_fabricacao, "done": bool(op.date_fabricacao and op.date_fabricacao <= now)},
            {"phase": "Estufagem", "date": op.date_estufagem, "done": bool(op.date_estufagem and op.date_estufagem <= now)},
            {"phase": "Embarcado", "date": op.date_embarcado, "done": bool(op.date_embarcado and op.date_embarcado <= now)},
            {"phase": "Transporte Marítimo", "date": op.date_transporte, "done": bool(op.date_transporte and op.date_transporte <= now)},
            {"phase": "Despacho Aduaneiro", "date": op.date_aduana, "done": bool(op.date_aduana and op.date_aduana <= now)},
            {"phase": "Entregue no CD", "date": op.date_entregue, "done": bool(op.date_entregue and op.date_entregue <= now)},
        ]

        # Containers details
        containers_detail = []
        for c in containers:
            c_items = [i for i in items if i.order_id == c.id]
            c_fob = sum(i.total_fob for i in c_items)
            c_cbm = sum((i.carton_cbm or 0.0) * (i.carton_quantity or 0) for i in c_items)
            c_cap = CONTAINER_STANDARD_CAPACITY_CBM.get(c.container_type or container_type, 68.0)
            c_occ = (c_cbm / c_cap * 100) if c_cap > 0 else 0.0

            containers_detail.append({
                "container_id": c.id,
                "name": c.name,
                "supplier": c.supplier,
                "status": c.status,
                "container_type": c.container_type,
                "items_count": len(c_items),
                "total_fob_usd": round(c_fob, 2),
                "total_cbm": round(c_cbm, 2),
                "capacity_cbm": c_cap,
                "occupancy_pct": round(c_occ, 1),
            })

        # Items details
        items_detail = []
        for i in items:
            item_cbm = (i.carton_cbm or 0.0) * (i.carton_quantity or 0)
            items_detail.append({
                "item_id": i.id,
                "sku": (i.product_sku or i.product_code or "").strip(),
                "name": i.product_name,
                "ncm": i.ncm_code,
                "ncm_taxes": ncm_taxes_map.get(i.ncm_code, {}),
                "supplier": i.supplier or i.exporter,
                "quantity": i.quantity,
                "unit_fob_usd": round(i.unit_fob, 2),
                "total_fob_usd": round(i.total_fob, 2),
                "cartons": i.carton_quantity,
                "total_cbm": round(item_cbm, 2),
                "cbm_share_pct": round((item_cbm / total_cbm * 100) if total_cbm > 0 else 0.0, 1),
                "is_spare_part": i.is_spare_part,
            })

        return {
            "operation": {
                "id": op.id,
                "name": op.name,
                "status": op.status,
                "invoice_number": op.invoice_number,
                "incoterms": op.incoterms,
                "container_type": op.container_type,
                "calculation_mode": op.calculation_mode,
                "exchange_rate": exchange_rate,
                "freight_usd": op.freight_value,
                "insurance_usd": op.insurance_value,
                "thc_brl": op.thc_value,
                "siscomex_brl": op.siscomex_value,
                "dispatch_port": op.dispatch_port,
                "dispatch_destination": op.dispatch_destination,
            },
            "totals": {
                "total_qty_units": total_qty,
                "total_fob_usd": round(total_fob_usd, 2),
                "total_fob_brl": round(total_fob_brl, 2),
                "total_cbm": round(total_cbm, 2),
                "container_capacity_cbm": container_cap_cbm,
                "cbm_occupancy_pct": round(cbm_occupancy_pct, 1),
                "cbm_remaining_cbm": round(max(0.0, container_cap_cbm - total_cbm), 2),
                "total_gross_weight_kg": round(total_gross_weight, 2),
                "containers_count": len(containers),
                "items_count": len(items),
            },
            "timeline": timeline_phases,
            "containers": containers_detail,
            "items": items_detail,
        }

    @classmethod
    def format_operation_text(cls, ctx: Dict[str, Any]) -> str:
        """
        Formats the operation data into a clean, markdown structured string for Gemini 3.8 Flash.
        """
        if not ctx:
            return "Nenhuma operação de importação encontrada."

        op = ctx.get("operation", {})
        totals = ctx.get("totals", {})
        containers = ctx.get("containers", [])
        items = ctx.get("items", [])
        timeline = ctx.get("timeline", [])

        lines = [
            f"# PROCESSO DE IMPORTAÇÃO: {op.get('name')} (ID: {op.get('id')})",
            f"- Status Atual: {op.get('status')} | Incoterm: {op.get('incoterms')} | Tipo Contêiner: {op.get('container_type')}",
            f"- Dólar de Fechamento/Orçado: R$ {op.get('exchange_rate', 1.0):.2f}",
            f"- Frete Internacional: USD {op.get('freight_usd', 0.0):.2f} | Seguro: USD {op.get('insurance_usd', 0.0):.2f} | Porto/Destino: {op.get('dispatch_port') or 'N/D'} -> {op.get('dispatch_destination') or 'N/D'}",
            "",
            "## CONSOLIDAÇÃO DE CARGA & OCUPAÇÃO CÚBICA (CBM):",
            f"- Total de Unidades: {totals.get('total_qty_units', 0):,} un",
            f"- Valor Total FOB: USD {totals.get('total_fob_usd', 0.0):,.2f} (R$ {totals.get('total_fob_brl', 0.0):,.2f})",
            f"- Volume CBM Total: {totals.get('total_cbm', 0.0)} m³ de {totals.get('container_capacity_cbm', 0.0)} m³ ({totals.get('cbm_occupancy_pct', 0.0)}% de ocupação)",
            f"- Espaço CBM Livre/Sobra: {totals.get('cbm_remaining_cbm', 0.0)} m³",
            f"- Peso Bruto Total: {totals.get('total_gross_weight_kg', 0.0):,.1f} kg",
            "",
            "## CONTÊINERES DO PROCESSO:",
        ]

        if not containers:
            lines.append("- Nenhum contêiner cadastrado nesta operação.")
        else:
            for c in containers:
                lines.append(
                    f"- Contêiner [{c['name']}] (Status: {c['status']}, Fornecedor: {c['supplier'] or 'N/D'}): "
                    f"FOB USD {c['total_fob_usd']:,.2f} | CBM: {c['total_cbm']} m³ ({c['occupancy_pct']}% ocupado) | {c['items_count']} itens"
                )

        lines.extend(["", "## ITENS / PRODUTOS EMBARCADOS:"])
        for it in items:
            ncm_tax = it.get("ncm_taxes", {})
            tax_str = f"II: {ncm_tax.get('ii_rate', 0)}%, IPI: {ncm_tax.get('ipi_rate', 0)}%, ICMS: {ncm_tax.get('icms_rate', 0)}%" if ncm_tax else "Tributos NCM não configurados"
            lines.append(
                f"- SKU [{it['sku']}] {it['name']}: {it['quantity']:,} un | FOB Unit: USD {it['unit_fob_usd']:.2f} (Total: USD {it['total_fob_usd']:,.2f}) | "
                f"CBM: {it['total_cbm']} m³ ({it['cbm_share_pct']}% da carga) | NCM {it['ncm']} ({tax_str})"
            )

        lines.extend(["", "## TIMELINE DE ETAPAS & DATAS:"])
        for ph in timeline:
            dt_str = ph["date"].strftime("%d/%m/%Y") if ph.get("date") else "Data não definida"
            done_str = "[CONCLUÍDO]" if ph["done"] else "[PENDENTE]"
            lines.append(f"- {ph['phase']}: {dt_str} {done_str}")

        return "\n".join(lines)
