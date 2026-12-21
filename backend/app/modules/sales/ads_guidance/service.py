"""Service layer for ADS Guidance Signals (L1-06).
=================================================

Computes deterministic guidance connecting availability, supply gaps,
forecast state, refund exposure, operational cases, and decision invalidations.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
import logging
from typing import Any, Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.inventory.models import Inventory
from app.modules.purchase.models import ImportOperation, PurchaseItem
from app.modules.sales.ads_guidance.contracts import (
    ActionType,
    AdsGuidanceSignal,
    AdsGuidanceState,
    GateInfo,
    SupplyGapDetail,
)
from app.modules.workflow.models import DecisionInvalidation, OperationalCase

logger = logging.getLogger(__name__)

ELIGIBLE_IMPORT_STATUSES = ["embarcado", "transporte", "aduana", "estufagem", "fabricacao"]
ACTIVE_CASE_STATUSES = ["OPEN", "IN_ANALYSIS", "ACTION_PROPOSED", "WAITING_EVIDENCE"]


class AdsGuidanceService:
    """Computes verifiable ADS guidance preserving tenant isolation and strict business rules."""

    @classmethod
    def _build_signal(
        cls,
        *,
        company_id: int,
        clean_sku: str,
        channel: str,
        period: str,
        today: date,
        inv: Optional[Inventory],
        purchase_rows: list[Any],
        linked_case_id: Optional[str],
        linked_task_id: Optional[int],
        latest_inval: Optional[DecisionInvalidation],
    ) -> AdsGuidanceSignal:
        # 1. Physical and Available Stock
        current_stock = float(getattr(inv, "quantity", 0) or 0)
        reserved_stock = float(getattr(inv, "reserved", 0) or 0)
        available_stock = max(0.0, current_stock - reserved_stock)
        product_name = getattr(inv, "product_name", None) or getattr(inv, "name", None) or clean_sku

        # 2. Daily Sales Rate / Run Rate (derived or fallback)
        daily_sales_rate = float(getattr(inv, "sales_velocity_30d", 0) or 0.0)
        if daily_sales_rate <= 0:
            daily_sales_rate = 5.0  # Conservative operational baseline if uncalibrated

        # 3. Inbound Shipments from Purchase Pipeline
        # Only consider eligible, in-flight operations with valid arrival dates
        next_inbound_arrival_date: Optional[date] = None
        next_inbound_qty = 0.0

        for item, op in purchase_rows:
            # Determine arrival date according to L1-02 priority
            dt = op.date_entregue or op.date_aduana or op.date_transporte or op.date_embarcado
            if dt:
                arr_date = dt.date() if isinstance(dt, datetime) else dt
                if arr_date >= today:
                    if next_inbound_arrival_date is None or arr_date < next_inbound_arrival_date:
                        next_inbound_arrival_date = arr_date
                        next_inbound_qty = float(item.quantity or 0)

        # 4. Supply Gap Computation
        days_until_stockout: Optional[int] = None
        stockout_date_str: Optional[str] = None
        if daily_sales_rate > 0:
            days_until_stockout = int(available_stock / daily_sales_rate)
            stockout_dt = today + timedelta(days=days_until_stockout)
            stockout_date_str = stockout_dt.isoformat()

        days_until_inbound: Optional[int] = None
        inbound_date_str: Optional[str] = None
        if next_inbound_arrival_date:
            days_until_inbound = (next_inbound_arrival_date - today).days
            inbound_date_str = next_inbound_arrival_date.isoformat()

        has_supply_gap = False
        supply_gap_days = 0
        gap_severity = "NONE"

        if days_until_stockout is not None and days_until_inbound is not None:
            if days_until_inbound > days_until_stockout:
                has_supply_gap = True
                supply_gap_days = days_until_inbound - days_until_stockout
                if supply_gap_days >= 15:
                    gap_severity = "CRITICAL"
                elif supply_gap_days >= 7:
                    gap_severity = "MEDIUM"
                else:
                    gap_severity = "LOW"
        elif available_stock <= 0 and days_until_inbound is not None:
            has_supply_gap = True
            supply_gap_days = days_until_inbound
            gap_severity = "CRITICAL"

        supply_gap_detail = SupplyGapDetail(
            current_stock=available_stock,
            daily_sales_rate=round(daily_sales_rate, 2),
            days_until_stockout=days_until_stockout,
            stockout_date=stockout_date_str,
            next_inbound_arrival_date=inbound_date_str,
            days_until_inbound=days_until_inbound,
            supply_gap_days=supply_gap_days,
            has_supply_gap=has_supply_gap,
            gap_severity=gap_severity,
        )

        # 6. Check Decision Invalidations (L1-05)
        is_invalidated = latest_inval is not None
        invalidation_reason = latest_inval.invalidation_reason if latest_inval else None

        # 7. Gates GF and GR Status
        gate_gf = GateInfo(
            gate="GF",
            status="PENDING",
            details="Demanda projetada sob contrato local (L1-03). Homologação de benchmark e quantis reais pendente.",
        )
        gate_gr = GateInfo(
            gate="GR",
            status="PENDING",
            details="Conciliação de devoluções em validação financeira (L1-04). Margem consolidada sujeita a ajustes de repasse.",
        )

        # 8. State and Action Determination
        evidence_list = [
            f"Estoque disponível: {int(available_stock)} un. (Físico: {int(current_stock)}, Reservado: {int(reserved_stock)})",
            f"Ritmo de vendas diário estimado: {daily_sales_rate:.1f} un./dia",
        ]
        if stockout_date_str:
            evidence_list.append(f"Estimativa de ruptura: {stockout_date_str} (em ~{days_until_stockout} dias)")
        if inbound_date_str:
            evidence_list.append(f"Próxima reposição elegível: {inbound_date_str} (em ~{days_until_inbound} dias, {int(next_inbound_qty)} un.)")

        if is_invalidated:
            evidence_list.append(f"Invalidação ativa: {invalidation_reason}")

        if has_supply_gap:
            if linked_case_id:
                state = AdsGuidanceState.MONITOR
                action_type = ActionType.MONITOR_CASE
                title = f"Ruptura Prevista — Caso {linked_case_id} em Acompanhamento"
                summary = (
                    f"Lacuna de abastecimento de {supply_gap_days} dias identificada. "
                    f"Incidente sob gestão com caso operacional e tarefa vinculada."
                )
                recommended_action = "Acompanhar prazo aduaneiro no Kanban e manter anúncios alinhados ao plano de contingência."
            else:
                state = AdsGuidanceState.DECIDE
                action_type = ActionType.MODERATE_BUDGET
                title = f"Risco de Ruptura — Lacuna de {supply_gap_days} dias antes da reposição"
                summary = (
                    f"O estoque atual esgota em ~{days_until_stockout} dias, mas o lote de reposição "
                    f"só chega em ~{days_until_inbound} dias (lacuna: {supply_gap_days} dias)."
                )
                recommended_action = (
                    f"Moderar investimento em campanhas de topo de funil para o SKU '{clean_sku}' "
                    f"para preservar estoque até a chegada do lote em {inbound_date_str or 'data prevista'}."
                )
        elif available_stock <= 0 and not next_inbound_arrival_date:
            state = AdsGuidanceState.INVESTIGATE
            action_type = ActionType.REQUEST_REVIEW
            title = "Estoque Zerado sem Reposição no Pipeline"
            summary = "Produto sem estoque físico disponível e sem importação ou compra em andamento no pipeline."
            recommended_action = "Verificar com o setor de compras se haverá novo lote antes de qualquer ativação em tráfego pago."
        else:
            state = AdsGuidanceState.MONITOR
            action_type = ActionType.MAINTAIN
            title = "Estoque e Reposição em Nível Adequado"
            summary = "Nenhuma lacuna de abastecimento identificada no horizonte projetado."
            recommended_action = "Manter teto de orçamento atual e acompanhar pacing diário de vendas e conversão."

        signal_id = f"ads_guidance:{company_id}:{clean_sku}:{channel}:{period}"

        return AdsGuidanceSignal(
            signal_id=signal_id,
            company_id=company_id,
            sku=clean_sku,
            product_name=product_name,
            channel=channel,
            period=period,
            state=state,
            title=title,
            summary=summary,
            recommended_action=recommended_action,
            action_type=action_type,
            supply_gap=supply_gap_detail,
            gate_gf=gate_gf,
            gate_gr=gate_gr,
            linked_case_id=linked_case_id,
            linked_task_id=linked_task_id,
            is_invalidated=is_invalidated,
            invalidation_reason=invalidation_reason,
            evidence=tuple(evidence_list),
            generated_at=utcnow(),
        )

    @classmethod
    async def get_guidance_for_sku_async(
        cls,
        db: AsyncSession,
        company_id: int,
        sku: str,
        channel: str = "geral",
        period: str = "2026-09",
        ref_date: Optional[date] = None,
    ) -> AdsGuidanceSignal:
        """Async implementation for FastAPI async dependencies."""
        today = ref_date or date.today()
        clean_sku = sku.strip()

        # 1. Physical and Available Stock
        inv_stmt = select(Inventory).where(
            Inventory.company_id == company_id,
            Inventory.sku == clean_sku,
        )
        inv_res = await db.execute(inv_stmt)
        inv = inv_res.scalars().first()

        # 3. Inbound Shipments from Purchase Pipeline
        pur_stmt = (
            select(PurchaseItem, ImportOperation)
            .join(ImportOperation, PurchaseItem.operation_id == ImportOperation.id)
            .where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.product_sku == clean_sku,
                ImportOperation.status.in_(ELIGIBLE_IMPORT_STATUSES),
            )
        )
        pur_res = await db.execute(pur_stmt)
        purchase_rows = pur_res.all()

        # 5. Check Active Operational Case (L1-05)
        case_stmt = (
            select(OperationalCase)
            .where(
                OperationalCase.company_id == company_id,
                OperationalCase.status.in_(ACTIVE_CASE_STATUSES),
            )
            .order_by(OperationalCase.created_at.desc())
        )
        case_res = await db.execute(case_stmt)
        active_cases = case_res.scalars().all()

        linked_case_id: Optional[str] = None
        linked_task_id: Optional[int] = None

        for c in active_cases:
            # Check if this SKU is in affected_entities
            entities = c.affected_entities or []
            if any(e.get("canonical_sku") == clean_sku or e.get("entity_id") == clean_sku for e in entities):
                linked_case_id = c.case_id
                linked_task_id = c.task_id
                break

        # 6. Check Decision Invalidations (L1-05)
        inv_stmt = (
            select(DecisionInvalidation)
            .where(
                DecisionInvalidation.company_id == company_id,
                DecisionInvalidation.sku == clean_sku,
            )
            .order_by(DecisionInvalidation.invalidated_at.desc())
            .limit(1)
        )
        inval_res = await db.execute(inv_stmt)
        latest_inval = inval_res.scalars().first()

        return cls._build_signal(
            company_id=company_id,
            clean_sku=clean_sku,
            channel=channel,
            period=period,
            today=today,
            inv=inv,
            purchase_rows=purchase_rows,
            linked_case_id=linked_case_id,
            linked_task_id=linked_task_id,
            latest_inval=latest_inval,
        )

    @classmethod
    async def list_guidance_async(
        cls,
        db: AsyncSession,
        company_id: int,
        channel: str = "geral",
        period: str = "2026-09",
        limit: int = 50,
    ) -> list[AdsGuidanceSignal]:
        """List ADS guidance signals for active SKUs within the company."""
        today = date.today()

        # 1. Inventory rows for the first `limit` distinct SKUs of the company
        sku_subquery = (
            select(Inventory.sku)
            .where(Inventory.company_id == company_id)
            .distinct()
            .limit(limit)
            .subquery()
        )
        inv_rows_res = await db.execute(
            select(Inventory).where(
                Inventory.company_id == company_id,
                Inventory.sku.in_(select(sku_subquery.c.sku)),
            )
        )
        inventory_rows = inv_rows_res.scalars().all()
        inv_by_stored_sku: dict[str, Inventory] = {}
        raw_skus: list[str] = []
        for inv_row in inventory_rows:
            raw_sku = inv_row.sku
            if not raw_sku or raw_sku in inv_by_stored_sku:
                continue
            inv_by_stored_sku[raw_sku] = inv_row
            raw_skus.append(raw_sku)

        if not raw_skus:
            return []

        ordered_skus = [str(raw_sku).strip() for raw_sku in raw_skus if str(raw_sku).strip()]
        query_skus = sorted(set(ordered_skus))

        # 2. Inbound Shipments from Purchase Pipeline (all SKUs in one query)
        purchases_by_sku: dict[str, list[tuple[PurchaseItem, ImportOperation]]] = {}
        pur_res = await db.execute(
            select(PurchaseItem, ImportOperation)
            .join(ImportOperation, PurchaseItem.operation_id == ImportOperation.id)
            .where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.product_sku.in_(query_skus),
                ImportOperation.status.in_(ELIGIBLE_IMPORT_STATUSES),
            )
        )
        for item, op in pur_res.all():
            purchases_by_sku.setdefault(item.product_sku, []).append((item, op))

        # 3. Active Operational Cases (company-level query)
        case_res = await db.execute(
            select(OperationalCase)
            .where(
                OperationalCase.company_id == company_id,
                OperationalCase.status.in_(ACTIVE_CASE_STATUSES),
            )
            .order_by(OperationalCase.created_at.desc())
        )
        case_by_sku: dict[str, tuple[Optional[str], Optional[int]]] = {}
        for c in case_res.scalars().all():
            for entity in c.affected_entities or []:
                for key in (entity.get("canonical_sku"), entity.get("entity_id")):
                    if isinstance(key, str) and key not in case_by_sku:
                        case_by_sku[key] = (c.case_id, c.task_id)

        # 4. Decision Invalidations (all SKUs in one query)
        inval_by_sku: dict[str, DecisionInvalidation] = {}
        inval_res = await db.execute(
            select(DecisionInvalidation)
            .where(
                DecisionInvalidation.company_id == company_id,
                DecisionInvalidation.sku.in_(query_skus),
            )
            .order_by(DecisionInvalidation.invalidated_at.desc())
        )
        for row in inval_res.scalars().all():
            inval_by_sku.setdefault(row.sku, row)

        signals: list[AdsGuidanceSignal] = []
        for clean_sku in ordered_skus:
            linked_case_id, linked_task_id = case_by_sku.get(clean_sku, (None, None))
            signals.append(
                cls._build_signal(
                    company_id=company_id,
                    clean_sku=clean_sku,
                    channel=channel,
                    period=period,
                    today=today,
                    inv=inv_by_stored_sku.get(clean_sku),
                    purchase_rows=purchases_by_sku.get(clean_sku, []),
                    linked_case_id=linked_case_id,
                    linked_task_id=linked_task_id,
                    latest_inval=inval_by_sku.get(clean_sku),
                )
            )

        # Sort: DECIDE first, then INVESTIGATE, then MONITOR
        priority = {AdsGuidanceState.DECIDE: 0, AdsGuidanceState.INVESTIGATE: 1, AdsGuidanceState.MONITOR: 2}
        signals.sort(key=lambda s: priority.get(s.state, 9))
        return signals
