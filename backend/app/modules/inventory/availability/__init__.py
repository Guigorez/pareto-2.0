"""Inventory Availability & Deterministic Projection Module (Pareto 3.0 - L1-02)."""

from .contracts import (
    AvailabilityProjectionResult,
    CoverageState,
    DemandPeriod,
    DisqualificationReason,
    InboundEntry,
    PhysicalStockPosition,
    ReadingContext,
    ReadingState,
    StockLevelState,
    TrajectoryPeriod,
)
from .engine import (
    compute_cumulative_availability,
    project_availability,
)
from .luneta_adapter import LunetaAvailabilityAdapter
from .service import AvailabilityService

__all__ = [
    "AvailabilityProjectionResult",
    "AvailabilityService",
    "CoverageState",
    "DemandPeriod",
    "DisqualificationReason",
    "InboundEntry",
    "LunetaAvailabilityAdapter",
    "PhysicalStockPosition",
    "ReadingContext",
    "ReadingState",
    "StockLevelState",
    "TrajectoryPeriod",
    "compute_cumulative_availability",
    "project_availability",
]
