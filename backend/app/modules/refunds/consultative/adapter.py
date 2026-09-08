"""Consultative refund adapter for Pareto 3.0 (L1-04).

Provides clean, auditable interpretation of refund records, preventing false totals
and reconciling financial deductions against marketplace payouts.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Optional, Sequence

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.refunds.models import Refund
from .contracts import (
    PhysicalReturnStatus,
    ProductTriageOutcome,
    RefundFinancialDimension,
    RefundFinancialSettlement,
    RefundPhysicalDimension,
    RefundProvenance,
    RefundRecoveryDimension,
    RefundRequestDimension,
    RefundRequestStatus,
    RefundSignalContract,
    RefundSummary,
)


class RefundConsultativeAdapter:
    """Adapter consultivo de reembolsos e pós-venda."""

    @classmethod
    def from_refund_model(cls, refund: Refund) -> RefundSignalContract:
        """Converte uma linha da tabela legada refunds no contrato semântico oficial."""
        if refund.company_id is None:
            raise ValueError("refund.company_id cannot be None")
        if refund.amount is None:
            raise ValueError("refund.amount cannot be None")

        amount_dec = Decimal(str(round(float(refund.amount), 2)))
        status_raw = str(refund.status or "PENDING").upper().strip()

        # Mapeamento da dimensão de solicitação
        if status_raw == "APPROVED":
            req_status = RefundRequestStatus.MERCHANT_APPROVED
            fin_status = RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE
            deducted_gross = amount_dec
            net_retained = amount_dec
        elif status_raw == "REJECTED":
            req_status = RefundRequestStatus.MERCHANT_REJECTED
            fin_status = RefundFinancialSettlement.UNKNOWN
            deducted_gross = None
            net_retained = None
        elif status_raw == "PENDING":
            req_status = RefundRequestStatus.REQUESTED
            fin_status = RefundFinancialSettlement.PENDING_SETTLEMENT
            deducted_gross = None
            net_retained = None
        else:
            req_status = RefundRequestStatus.UNKNOWN
            fin_status = RefundFinancialSettlement.UNKNOWN
            deducted_gross = None
            net_retained = None

        request_dim = RefundRequestDimension(
            status=req_status,
            request_date=refund.request_date,
            reason_code=refund.reason,
        )

        # Na tabela legada refunds, não há conciliação com extrato bancário
        financial_dim = RefundFinancialDimension(
            settlement_status=fin_status,
            settlement_date=refund.updated_at if req_status == RefundRequestStatus.MERCHANT_APPROVED else None,
            amount_deducted_gross=deducted_gross,
            marketplace_commission_refunded=None,
            net_amount_retained=net_retained,
            currency="BRL",
            already_deducted_in_payout=False,
        )

        # Retorno físico e triagem não são persistidos na tabela refunds
        physical_dim = RefundPhysicalDimension(
            return_status=PhysicalReturnStatus.UNKNOWN,
            tracking_code=None,
            receipt_date=None,
        )

        recovery_dim = RefundRecoveryDimension(
            triage_outcome=ProductTriageOutcome.NOT_APPLICABLE,
            quantity_restocked=0,
            quantity_scrapped=0,
        )

        provenance = RefundProvenance(
            source_table="refunds",
            source_record_id=refund.id,
            has_raw_status_evidence=False,
            raw_status_name=refund.status,
            notes=(
                "Mapeado da tabela legada refunds. Evidências de status bruto e devolução física "
                "não são persistidas no modelo legado.",
            ),
        )

        sku_val = refund.sku.strip() if refund.sku and refund.sku.strip() else None
        order_val = str(refund.order_id or f"LEGACY-REF-{refund.id}").strip()

        return RefundSignalContract(
            company_id=int(refund.company_id),
            marketplace="outros",
            order_id=order_val,
            canonical_sku=sku_val,
            item_index=0,
            request_dimension=request_dim,
            financial_dimension=financial_dim,
            physical_dimension=physical_dim,
            recovery_dimension=recovery_dim,
            provenance=provenance,
        )

    @classmethod
    def build_summary(
        cls,
        signals: Sequence[RefundSignalContract],
        *,
        company_id: int,
        canonical_sku: Optional[str] = None,
    ) -> RefundSummary:
        """Consolida os sinais de reembolso em um resumo consultivo auditável.

        Garante a correção de F13:
        - Rejeitados não são somados como perda financeira.
        - Pendentes são quantificados separadamente como passivo em potencial.
        - Apenas sinais liquidados somam em confirmed_settled_amount.
        """
        if company_id <= 0:
            raise ValueError("company_id must be positive")

        matching_signals = [
            sig
            for sig in signals
            if sig.company_id == company_id
            and (canonical_sku is None or sig.canonical_sku == canonical_sku)
        ]

        total_signals = len(matching_signals)
        requested_count = 0
        approved_count = 0
        rejected_count = 0

        gross_requested = Decimal("0.00")
        confirmed_settled = Decimal("0.00")
        already_deducted_payout = Decimal("0.00")
        pending_settlement = Decimal("0.00")

        units_restocked = 0
        units_scrapped = 0
        has_unverified_evidence = False

        for sig in matching_signals:
            if not sig.provenance.has_raw_status_evidence:
                has_unverified_evidence = True

            status = sig.request_dimension.status
            if status == RefundRequestStatus.REQUESTED:
                requested_count += 1
            elif status == RefundRequestStatus.MERCHANT_APPROVED:
                approved_count += 1
            elif status == RefundRequestStatus.MERCHANT_REJECTED:
                rejected_count += 1

            fin = sig.financial_dimension
            if fin.amount_deducted_gross is not None:
                gross_requested += fin.amount_deducted_gross

            if fin.settlement_status in (
                RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE,
                RefundFinancialSettlement.DIRECT_REVERSAL,
            ):
                if fin.net_amount_retained is not None:
                    confirmed_settled += fin.net_amount_retained
                    if fin.already_deducted_in_payout:
                        already_deducted_payout += fin.net_amount_retained
            elif fin.settlement_status == RefundFinancialSettlement.PENDING_SETTLEMENT:
                if fin.amount_deducted_gross is not None:
                    pending_settlement += fin.amount_deducted_gross

            rec = sig.recovery_dimension
            units_restocked += rec.quantity_restocked
            units_scrapped += rec.quantity_scrapped

        notes: list[str] = []
        if total_signals == 0:
            integrity = "EMPTY_VALID"
            notes.append("Nenhum sinal de reembolso registrado para o filtro consultado.")
        elif has_unverified_evidence:
            integrity = "PARTIAL_UNVERIFIED_EVIDENCE"
            notes.append(
                "Sinais contêm origens sem comprovação de status bruto ou conciliação de repasse."
            )
        else:
            integrity = "COMPLETE"

        return RefundSummary(
            company_id=company_id,
            canonical_sku=canonical_sku,
            total_signals_count=total_signals,
            requested_signals_count=requested_count,
            approved_signals_count=approved_count,
            rejected_signals_count=rejected_count,
            gross_requested_amount=gross_requested,
            confirmed_settled_amount=confirmed_settled,
            already_deducted_payout_amount=already_deducted_payout,
            pending_settlement_amount=pending_settlement,
            units_restocked=units_restocked,
            units_scrapped=units_scrapped,
            data_integrity=integrity,
            limitations_notes=tuple(notes),
        )

    @classmethod
    def build_luneta_refund_context(cls, summary: RefundSummary) -> dict[str, Any]:
        """Gera o contexto consultivo de reembolsos para os copilotos (Luneta/ADS).

        Apresenta fatos e restrições de interpretação sem alterar arbitrariamente a margem oficial.
        """
        has_activity = summary.total_signals_count > 0
        has_leakage_risk = summary.pending_settlement_amount > Decimal("0.00")

        return {
            "has_refund_activity": has_activity,
            "data_integrity": summary.data_integrity,
            "confirmed_refund_amount_brl": float(summary.confirmed_settled_amount),
            "pending_refund_exposure_brl": float(summary.pending_settlement_amount),
            "already_deducted_in_payout_brl": float(summary.already_deducted_payout_amount),
            "approved_count": summary.approved_signals_count,
            "rejected_count": summary.rejected_signals_count,
            "pending_count": summary.requested_signals_count,
            "has_pending_financial_risk": has_leakage_risk,
            "interpretation_restriction": (
                "Valores já descontados no repasse bancário não devem ser deduzidos novamente "
                "da margem líquida oficial. Solicitações rejeitadas não configuram perda financeira."
            ),
        }

    @classmethod
    async def fetch_refund_signals(
        cls,
        session: AsyncSession,
        *,
        company_id: int,
        canonical_sku: Optional[str] = None,
        order_id: Optional[str] = None,
    ) -> Sequence[RefundSignalContract]:
        """Consulta sinais na tabela refunds aplicando tenancy e filtros estritos."""
        if company_id <= 0:
            raise ValueError("company_id must be positive")

        stmt = select(Refund).where(Refund.company_id == company_id)
        if canonical_sku:
            stmt = stmt.where(Refund.sku == canonical_sku.strip())
        if order_id:
            stmt = stmt.where(Refund.order_id == order_id.strip())

        res = await session.execute(stmt)
        records = res.scalars().all()

        return tuple(cls.from_refund_model(r) for r in records)
