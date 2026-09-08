"""Semantic contracts for inventory availability and deterministic projection.

Pareto 3.0 — L1-02.
Strictly distinguishes verified facts from missing data, source errors,
empty valid results, and unqualified purchase milestones.
"""

from __future__ import annotations

import dataclasses
import math
from datetime import date
from enum import Enum
from typing import Any, Optional, Sequence


class ReadingState(str, Enum):
    """Overall state of a source query or projection."""

    SUCCESS = "SUCCESS"
    EMPTY_VALID = "EMPTY_VALID"
    PARTIAL = "PARTIAL"
    UNKNOWN = "UNKNOWN"
    SOURCE_ERROR = "SOURCE_ERROR"


class DisqualificationReason(str, Enum):
    """Reason why an inbound purchase order/operation is not qualified as vendable."""

    Q01_ADUANA_NOT_VENDABLE = "Q01_ADUANA_NOT_VENDABLE"
    OPERATION_DRAFT_OR_CANCELLED = "OPERATION_DRAFT_OR_CANCELLED"
    PLANNING_STAGE_UNCONFIRMED = "PLANNING_STAGE_UNCONFIRMED"
    ALREADY_DELIVERED_PREVENT_DOUBLE_COUNTING = "ALREADY_DELIVERED_PREVENT_DOUBLE_COUNTING"
    MISSING_MILESTONE_DATE = "MISSING_MILESTONE_DATE"
    UNKNOWN_QUANTITY = "UNKNOWN_QUANTITY"
    UNCONCILIATED_RECEIVED_QUANTITY = "UNCONCILIATED_RECEIVED_QUANTITY"
    OTHER = "OTHER"


class StockLevelState(str, Enum):
    """Integrity state of the stock position."""

    KNOWN = "KNOWN"
    PARTIAL = "PARTIAL"
    UNKNOWN = "UNKNOWN"


class CoverageState(str, Enum):
    """Coverage outcome for a specific period in the trajectory."""

    COVERED = "COVERED"
    DEFICIT = "DEFICIT"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    UNKNOWN = "UNKNOWN"


@dataclasses.dataclass(frozen=True)
class ReadingContext:
    """Authentication and audit context for the availability read."""

    company_id: int
    user_id: Optional[str] = None
    reference_date: Optional[date] = None
    timezone: str = "America/Sao_Paulo"
    snapshot_version: Optional[str] = None
    allow_unverified_blocked: bool = False

    def __post_init__(self) -> None:
        if not isinstance(self.company_id, int) or self.company_id <= 0:
            raise ValueError("company_id must be a positive integer")


@dataclasses.dataclass(frozen=True)
class PhysicalStockPosition:
    """Current stock position verified from source (ERP / Inventory).

    Vendable quantity is ONLY computed when physical, reserved, and blocked
    are all known. If blocked stock is untracked in source, vendable is None
    unless allow_unverified_blocked=True is explicitly granted.
    """

    physical_quantity: Optional[float]
    reserved_quantity: Optional[float]
    blocked_quantity: Optional[float]
    vendable_quantity: Optional[float]
    state: StockLevelState
    unavailability_reason: Optional[str] = None

    @classmethod
    def from_quantities(
        cls,
        *,
        physical: Optional[float],
        reserved: Optional[float] = 0.0,
        blocked: Optional[float] = None,
        allow_unverified_blocked: bool = False,
    ) -> PhysicalStockPosition:
        if physical is None or reserved is None:
            return cls(
                physical_quantity=physical,
                reserved_quantity=reserved,
                blocked_quantity=blocked,
                vendable_quantity=None,
                state=StockLevelState.UNKNOWN,
                unavailability_reason="PHYSICAL_OR_RESERVED_STOCK_UNKNOWN",
            )

        if blocked is None:
            if allow_unverified_blocked:
                vendable = max(0.0, float(physical) - float(reserved))
                return cls(
                    physical_quantity=float(physical),
                    reserved_quantity=float(reserved),
                    blocked_quantity=None,
                    vendable_quantity=vendable,
                    state=StockLevelState.PARTIAL,
                    unavailability_reason="BLOCKED_STOCK_NOT_TRACKED_IN_SOURCE_ASSUMED_ZERO_WITH_FLAG",
                )
            return cls(
                physical_quantity=float(physical),
                reserved_quantity=float(reserved),
                blocked_quantity=None,
                vendable_quantity=None,
                state=StockLevelState.PARTIAL,
                unavailability_reason="BLOCKED_STOCK_NOT_TRACKED_IN_SOURCE",
            )

        vendable = max(0.0, float(physical) - float(reserved) - float(blocked))
        return cls(
            physical_quantity=float(physical),
            reserved_quantity=float(reserved),
            blocked_quantity=float(blocked),
            vendable_quantity=vendable,
            state=StockLevelState.KNOWN,
            unavailability_reason=None,
        )


@dataclasses.dataclass(frozen=True)
class InboundEntry:
    """Individual purchase / import replenishment entry."""

    item_id: Optional[int]
    order_id: Optional[int]
    operation_id: Optional[int]
    operation_name: Optional[str]
    sku: str
    stage: str
    ordered_quantity: float
    is_qualified: bool
    variant_sku: Optional[str] = None
    milestone_date: Optional[date] = None
    milestone_type: str = "ESTIMATED"
    received_quantity: Optional[float] = None
    remaining_quantity: Optional[float] = None
    disqualification_reason: Optional[DisqualificationReason] = None
    confidence: str = "CONFIRMED"
    notes: Optional[str] = None

    def __post_init__(self) -> None:
        if not self.sku or not str(self.sku).strip():
            raise ValueError("InboundEntry sku cannot be empty")
        if self.ordered_quantity < 0.0:
            raise ValueError("ordered_quantity cannot be negative")


@dataclasses.dataclass(frozen=True)
class DemandPeriod:
    """Demand profile expected for a given time period."""

    period_index: int
    start_date: date
    end_date: date
    expected_quantity: Optional[float]
    is_known: bool
    is_zero: bool = False

    @classmethod
    def known(
        cls,
        period_index: int,
        start_date: date,
        end_date: date,
        quantity: float,
    ) -> DemandPeriod:
        qty = float(quantity)
        if qty < 0.0:
            raise ValueError("demand quantity cannot be negative")
        return cls(
            period_index=period_index,
            start_date=start_date,
            end_date=end_date,
            expected_quantity=qty,
            is_known=True,
            is_zero=math.isclose(qty, 0.0, abs_tol=1e-9),
        )

    @classmethod
    def unknown(
        cls,
        period_index: int,
        start_date: date,
        end_date: date,
    ) -> DemandPeriod:
        return cls(
            period_index=period_index,
            start_date=start_date,
            end_date=end_date,
            expected_quantity=None,
            is_known=False,
            is_zero=False,
        )


@dataclasses.dataclass(frozen=True)
class TrajectoryPeriod:
    """State of availability at a single discrete time step in the horizon."""

    period_index: int
    start_date: date
    end_date: date
    starting_stock: Optional[float]
    inbound_quantity: float
    inbounds: tuple[InboundEntry, ...]
    demand_quantity: Optional[float]
    ending_stock: Optional[float]
    coverage_state: CoverageState
    unmet_demand: Optional[float]
    deficit_interval: bool = False


@dataclasses.dataclass(frozen=True)
class AvailabilityProjectionResult:
    """Deterministic, auditable availability projection across a horizon."""

    company_id: int
    sku: str
    reference_date: date
    frequency: str
    horizon_periods: int
    reading_state: ReadingState
    initial_stock: PhysicalStockPosition
    trajectory: tuple[TrajectoryPeriod, ...]
    deficit_intervals: tuple[tuple[int, int], ...]
    first_stockout_date: Optional[date]
    qualified_inbounds: tuple[InboundEntry, ...]
    unqualified_inbounds: tuple[InboundEntry, ...]
    q01_pending: bool
    variant_sku: Optional[str] = None
    metadata: dict[str, Any] = dataclasses.field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "company_id": self.company_id,
            "sku": self.sku,
            "variant_sku": self.variant_sku,
            "reference_date": self.reference_date.isoformat(),
            "frequency": self.frequency,
            "horizon_periods": self.horizon_periods,
            "reading_state": self.reading_state.value,
            "initial_stock": {
                "physical": self.initial_stock.physical_quantity,
                "reserved": self.initial_stock.reserved_quantity,
                "blocked": self.initial_stock.blocked_quantity,
                "vendable": self.initial_stock.vendable_quantity,
                "state": self.initial_stock.state.value,
                "unavailability_reason": self.initial_stock.unavailability_reason,
            },
            "first_stockout_date": (
                self.first_stockout_date.isoformat()
                if self.first_stockout_date
                else None
            ),
            "deficit_intervals": list(self.deficit_intervals),
            "qualified_inbound_count": len(self.qualified_inbounds),
            "unqualified_inbound_count": len(self.unqualified_inbounds),
            "q01_pending": self.q01_pending,
            "trajectory": [
                {
                    "period_index": t.period_index,
                    "start_date": t.start_date.isoformat(),
                    "end_date": t.end_date.isoformat(),
                    "starting_stock": t.starting_stock,
                    "inbound_quantity": t.inbound_quantity,
                    "demand_quantity": t.demand_quantity,
                    "ending_stock": t.ending_stock,
                    "coverage_state": t.coverage_state.value,
                    "unmet_demand": t.unmet_demand,
                    "deficit_interval": t.deficit_interval,
                }
                for t in self.trajectory
            ],
            "metadata": dict(self.metadata),
        }
