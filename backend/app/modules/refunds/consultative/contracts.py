"""Semantic contracts for consultative refunds and post-sales in Pareto 3.0 (L1-04).

Resolves findings F13, F14, F15, and guideline R03:
1. Segregates request, financial settlement, physical return, and recovery dimensions.
2. Prevents double deduction in DRE (recognizes payouts where discount is already netted).
3. Eliminates false totals in statistics (rejected/pending requests are not counted as settled losses).
4. Maintains strict tenant isolation and canonical SKU mapping.
"""

from __future__ import annotations

import dataclasses
from datetime import datetime
from decimal import Decimal
from enum import Enum
import hashlib
from typing import Any, Optional


class RefundRequestStatus(str, Enum):
    """Estado da solicitação comercial de reembolso."""

    REQUESTED = "REQUESTED"  # Solicitação aberta pelo comprador
    MERCHANT_APPROVED = "MERCHANT_APPROVED"  # Lojista ou plataforma autorizou o reembolso
    MERCHANT_REJECTED = "MERCHANT_REJECTED"  # Solicitação recusada (não gera perda financeira)
    DISPUTED = "DISPUTED"  # Em mediação / moderação pela plataforma
    UNKNOWN = "UNKNOWN"  # Não informado na fonte legada


class RefundFinancialSettlement(str, Enum):
    """Estado da liquidação financeira do reembolso."""

    PENDING_SETTLEMENT = "PENDING_SETTLEMENT"  # Autorizado mas ainda não debitado
    DEDUCTED_BY_MARKETPLACE = "DEDUCTED_BY_MARKETPLACE"  # Descontado no repasse/extrato
    DIRECT_REVERSAL = "DIRECT_REVERSAL"  # Estorno bancário / Pix / cartão direto
    UNKNOWN = "UNKNOWN"  # Liquidação não rastreada na fonte


class PhysicalReturnStatus(str, Enum):
    """Estado do fluxo logístico de retorno da mercadoria."""

    NO_RETURN_REQUIRED = "NO_RETURN_REQUIRED"  # Reembolso concedido sem exigência de devolução
    AWAITING_RETURN = "AWAITING_RETURN"  # Aguardando postagem ou trânsito reverso
    RECEIVED_IN_CD = "RECEIVED_IN_CD"  # Pacote recebido fisicamente no armazém/CD
    UNKNOWN = "UNKNOWN"  # Sem rastreamento reverso no modelo de dados


class ProductTriageOutcome(str, Enum):
    """Resultado da conferência e destinação física do item devolvido."""

    RESTOCKED_VENDABLE = "RESTOCKED_VENDABLE"  # Reincorporado ao estoque vendável
    SCRAPPED_LOSS = "SCRAPPED_LOSS"  # Descarte, avaria, sucata ou perda total
    PENDING_TRIAGE = "PENDING_TRIAGE"  # Recebido no CD mas ainda em quarentena/inspeção
    NOT_APPLICABLE = "NOT_APPLICABLE"  # Não houve retorno físico ou triagem não aplicável


@dataclasses.dataclass(frozen=True)
class RefundRequestDimension:
    """Dimensão 1: Solicitação e Decisão Comercial."""

    status: RefundRequestStatus
    request_date: Optional[datetime] = None
    reason_code: Optional[str] = None


@dataclasses.dataclass(frozen=True)
class RefundFinancialDimension:
    """Dimensão 2: Movimento Financeiro Realizado.

    Garante precisão decimal monetária e prevenção contra dupla dedução.
    """

    settlement_status: RefundFinancialSettlement
    settlement_date: Optional[datetime] = None
    amount_deducted_gross: Optional[Decimal] = None
    marketplace_commission_refunded: Optional[Decimal] = None
    net_amount_retained: Optional[Decimal] = None
    currency: str = "BRL"
    already_deducted_in_payout: bool = False

    def __post_init__(self) -> None:
        if self.amount_deducted_gross is not None and self.amount_deducted_gross < Decimal("0.00"):
            raise ValueError("amount_deducted_gross cannot be negative")
        if self.net_amount_retained is not None and self.net_amount_retained < Decimal("0.00"):
            raise ValueError("net_amount_retained cannot be negative")


@dataclasses.dataclass(frozen=True)
class RefundPhysicalDimension:
    """Dimensão 3: Movimento Físico de Mercadoria."""

    return_status: PhysicalReturnStatus = PhysicalReturnStatus.UNKNOWN
    tracking_code: Optional[str] = None
    receipt_date: Optional[datetime] = None


@dataclasses.dataclass(frozen=True)
class RefundRecoveryDimension:
    """Dimensão 4: Recuperação e Destinação do Estoque."""

    triage_outcome: ProductTriageOutcome = ProductTriageOutcome.NOT_APPLICABLE
    quantity_restocked: int = 0
    quantity_scrapped: int = 0

    def __post_init__(self) -> None:
        if self.quantity_restocked < 0:
            raise ValueError("quantity_restocked cannot be negative")
        if self.quantity_scrapped < 0:
            raise ValueError("quantity_scrapped cannot be negative")


@dataclasses.dataclass(frozen=True)
class RefundProvenance:
    """Rastreabilidade de origem e evidências de status brutos."""

    source_table: str  # "refunds", "marketplace_sales_records", "synthetic_fixture", "none"
    source_record_id: Optional[int] = None
    has_raw_status_evidence: bool = False
    raw_status_name: Optional[str] = None
    notes: tuple[str, ...] = ()


@dataclasses.dataclass(frozen=True)
class RefundSignalContract:
    """Contrato oficial de sinal consultivo de reembolso e pós-venda (L1-04)."""

    company_id: int
    marketplace: str
    order_id: str
    canonical_sku: Optional[str] = None
    item_index: int = 0

    request_dimension: RefundRequestDimension = dataclasses.field(
        default_factory=lambda: RefundRequestDimension(status=RefundRequestStatus.UNKNOWN)
    )
    financial_dimension: RefundFinancialDimension = dataclasses.field(
        default_factory=lambda: RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.UNKNOWN
        )
    )
    physical_dimension: RefundPhysicalDimension = dataclasses.field(
        default_factory=lambda: RefundPhysicalDimension()
    )
    recovery_dimension: RefundRecoveryDimension = dataclasses.field(
        default_factory=lambda: RefundRecoveryDimension()
    )
    provenance: RefundProvenance = dataclasses.field(
        default_factory=lambda: RefundProvenance(source_table="none")
    )

    signal_id: str = ""

    def __post_init__(self) -> None:
        if self.company_id <= 0:
            raise ValueError("company_id must be positive")
        if not self.order_id.strip():
            raise ValueError("order_id cannot be empty")
        if self.item_index < 0:
            raise ValueError("item_index cannot be negative")

        # Geração determinística de signal_id para idempotência
        if not self.signal_id:
            raw_key = (
                f"{self.company_id}:{self.marketplace.lower()}:{self.order_id.strip()}:"
                f"{self.item_index}:{self.canonical_sku or 'NO_SKU'}:"
                f"{self.provenance.source_table}:{self.provenance.source_record_id or 0}"
            )
            sig = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()[:16]
            object.__setattr__(self, "signal_id", f"REF-{sig}")

    @property
    def is_effective_financial_loss(self) -> bool:
        """Verifica se o sinal representa uma perda financeira liquidada efetiva."""
        if self.request_dimension.status == RefundRequestStatus.MERCHANT_REJECTED:
            return False
        return (
            self.financial_dimension.settlement_status
            == RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE
            and self.financial_dimension.net_amount_retained is not None
            and self.financial_dimension.net_amount_retained > Decimal("0.00")
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "signal_id": self.signal_id,
            "company_id": self.company_id,
            "marketplace": self.marketplace,
            "order_id": self.order_id,
            "canonical_sku": self.canonical_sku,
            "item_index": self.item_index,
            "request_dimension": {
                "status": self.request_dimension.status.value,
                "request_date": (
                    self.request_dimension.request_date.isoformat()
                    if self.request_dimension.request_date
                    else None
                ),
                "reason_code": self.request_dimension.reason_code,
            },
            "financial_dimension": {
                "settlement_status": self.financial_dimension.settlement_status.value,
                "settlement_date": (
                    self.financial_dimension.settlement_date.isoformat()
                    if self.financial_dimension.settlement_date
                    else None
                ),
                "amount_deducted_gross": (
                    str(self.financial_dimension.amount_deducted_gross)
                    if self.financial_dimension.amount_deducted_gross is not None
                    else None
                ),
                "marketplace_commission_refunded": (
                    str(self.financial_dimension.marketplace_commission_refunded)
                    if self.financial_dimension.marketplace_commission_refunded is not None
                    else None
                ),
                "net_amount_retained": (
                    str(self.financial_dimension.net_amount_retained)
                    if self.financial_dimension.net_amount_retained is not None
                    else None
                ),
                "currency": self.financial_dimension.currency,
                "already_deducted_in_payout": self.financial_dimension.already_deducted_in_payout,
            },
            "physical_dimension": {
                "return_status": self.physical_dimension.return_status.value,
                "tracking_code": self.physical_dimension.tracking_code,
                "receipt_date": (
                    self.physical_dimension.receipt_date.isoformat()
                    if self.physical_dimension.receipt_date
                    else None
                ),
            },
            "recovery_dimension": {
                "triage_outcome": self.recovery_dimension.triage_outcome.value,
                "quantity_restocked": self.recovery_dimension.quantity_restocked,
                "quantity_scrapped": self.recovery_dimension.quantity_scrapped,
            },
            "provenance": {
                "source_table": self.provenance.source_table,
                "source_record_id": self.provenance.source_record_id,
                "has_raw_status_evidence": self.provenance.has_raw_status_evidence,
                "raw_status_name": self.provenance.raw_status_name,
                "notes": list(self.provenance.notes),
            },
            "is_effective_financial_loss": self.is_effective_financial_loss,
        }


@dataclasses.dataclass(frozen=True)
class RefundSummary:
    """Resumo consultivo consolidado de reembolsos para um SKU ou Empresa."""

    company_id: int
    canonical_sku: Optional[str]
    total_signals_count: int
    requested_signals_count: int
    approved_signals_count: int
    rejected_signals_count: int
    gross_requested_amount: Decimal
    confirmed_settled_amount: Decimal
    already_deducted_payout_amount: Decimal
    pending_settlement_amount: Decimal
    units_restocked: int
    units_scrapped: int
    data_integrity: str  # "COMPLETE", "PARTIAL_UNVERIFIED_EVIDENCE", "EMPTY_VALID", "SOURCE_ERROR"
    limitations_notes: tuple[str, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {
            "company_id": self.company_id,
            "canonical_sku": self.canonical_sku,
            "total_signals_count": self.total_signals_count,
            "requested_signals_count": self.requested_signals_count,
            "approved_signals_count": self.approved_signals_count,
            "rejected_signals_count": self.rejected_signals_count,
            "gross_requested_amount": str(self.gross_requested_amount),
            "confirmed_settled_amount": str(self.confirmed_settled_amount),
            "already_deducted_payout_amount": str(self.already_deducted_payout_amount),
            "pending_settlement_amount": str(self.pending_settlement_amount),
            "units_restocked": self.units_restocked,
            "units_scrapped": self.units_scrapped,
            "data_integrity": self.data_integrity,
            "limitations_notes": list(self.limitations_notes),
        }
