"""Consultative refunds module exports for Pareto 3.0 (L1-04)."""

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
from .adapter import RefundConsultativeAdapter

__all__ = [
    "PhysicalReturnStatus",
    "ProductTriageOutcome",
    "RefundConsultativeAdapter",
    "RefundFinancialDimension",
    "RefundFinancialSettlement",
    "RefundPhysicalDimension",
    "RefundProvenance",
    "RefundRecoveryDimension",
    "RefundRequestDimension",
    "RefundRequestStatus",
    "RefundSignalContract",
    "RefundSummary",
]
