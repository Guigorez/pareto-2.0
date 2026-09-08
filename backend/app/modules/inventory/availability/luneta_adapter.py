"""Luneta & Copilot Availability Adapter.

Pareto 3.0 — L1-02.
Internal adapter that bridges the deterministic availability projection
to the context format used by Luneta / Guilhermina / Nala agents.
Prevents the legacy anti-pattern of summing future shipments to mask near-term stockouts.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Optional

from sqlmodel import Session

from .contracts import (
    AvailabilityProjectionResult,
    CoverageState,
    DemandPeriod,
    ReadingState,
)
from .service import AvailabilityService


class LunetaAvailabilityAdapter:
    """Consolidates availability projection into an auditable context for Luneta."""

    @classmethod
    def get_sku_availability_context(
        cls,
        session: Session,
        *,
        company_id: int,
        sku: str,
        reference_date: date,
        daily_run_rate: float,
        horizon_days: int = 45,
        allow_unverified_blocked: bool = True,
    ) -> dict[str, Any]:
        """Compute accurate availability context for a SKU without premature summing.

        Replaces:
        - `coverage_days = round(available_stock / daily_run_rate)`
        - `total_incoming_qty = sum(s.qty for s in shipments)`
        With temporal trajectory, detecting if stock runs out before incoming shipments arrive.
        """
        # Generate daily demand series
        demand_periods: list[DemandPeriod] = []
        for i in range(horizon_days):
            p_date = reference_date + timedelta(days=i)
            demand_periods.append(
                DemandPeriod.known(
                    period_index=i,
                    start_date=p_date,
                    end_date=p_date,
                    quantity=max(0.0, float(daily_run_rate)),
                )
            )

        projection: AvailabilityProjectionResult = AvailabilityService.get_projection(
            session,
            company_id=company_id,
            sku=sku,
            reference_date=reference_date,
            demand_series=demand_periods,
            frequency="D",
            allow_unverified_blocked=allow_unverified_blocked,
        )

        initial_vendable = projection.initial_stock.vendable_quantity
        has_initial_stock = initial_vendable is not None and initial_vendable > 0.0

        # Calculate exact coverage days until first deficit
        coverage_days_accurate: Optional[int] = None
        if projection.first_stockout_date is not None:
            coverage_days_accurate = (projection.first_stockout_date - reference_date).days
        elif has_initial_stock and daily_run_rate > 0.0:
            coverage_days_accurate = horizon_days  # Covered throughout the evaluated horizon
        elif not has_initial_stock and daily_run_rate > 0.0:
            coverage_days_accurate = 0

        # Check if there is an inbound that arrives AFTER stockout has already occurred
        has_deficit_before_inbound = False
        if projection.first_stockout_date is not None and projection.qualified_inbounds:
            earliest_inbound = min(
                (e.milestone_date for e in projection.qualified_inbounds if e.milestone_date is not None),
                default=None,
            )
            if earliest_inbound is not None and earliest_inbound > projection.first_stockout_date:
                has_deficit_before_inbound = True

        return {
            "sku": sku,
            "reference_date": reference_date.isoformat(),
            "reading_state": projection.reading_state.value,
            "stock_position": {
                "physical": projection.initial_stock.physical_quantity,
                "reserved": projection.initial_stock.reserved_quantity,
                "vendable": projection.initial_stock.vendable_quantity,
                "state": projection.initial_stock.state.value,
                "unavailability_reason": projection.initial_stock.unavailability_reason,
            },
            "metrics": {
                "daily_run_rate": daily_run_rate,
                "coverage_days_accurate": coverage_days_accurate,
                "first_stockout_date": (
                    projection.first_stockout_date.isoformat()
                    if projection.first_stockout_date
                    else None
                ),
                "has_deficit_before_inbound": has_deficit_before_inbound,
                "deficit_period_count": sum(
                    1 for t in projection.trajectory if t.coverage_state == CoverageState.DEFICIT
                ),
            },
            "inbounds": {
                "qualified_count": len(projection.qualified_inbounds),
                "qualified_items": [
                    {
                        "operation_name": e.operation_name,
                        "quantity": e.remaining_quantity or e.ordered_quantity,
                        "milestone_date": e.milestone_date.isoformat() if e.milestone_date else None,
                        "stage": e.stage,
                    }
                    for e in projection.qualified_inbounds
                ],
                "unqualified_count": len(projection.unqualified_inbounds),
                "unqualified_items": [
                    {
                        "operation_name": e.operation_name,
                        "quantity": e.ordered_quantity,
                        "reason": e.disqualification_reason.value if e.disqualification_reason else "UNKNOWN",
                        "notes": e.notes,
                    }
                    for e in projection.unqualified_inbounds
                ],
            },
            "q01_pending": projection.q01_pending,
        }
