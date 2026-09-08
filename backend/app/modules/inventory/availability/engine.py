"""Deterministic Availability Projection Engine.

Pareto 3.0 — L1-02.
Pure, side-effect-free calculation engine for stock trajectories across time.
Handles discrete periods, inbound milestones, and demand profiles without
making arbitrary assumptions or synthesizing missing data.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from datetime import date
from typing import Any, Optional

import numpy as np

from .contracts import (
    AvailabilityProjectionResult,
    CoverageState,
    DemandPeriod,
    DisqualificationReason,
    InboundEntry,
    PhysicalStockPosition,
    ReadingState,
    TrajectoryPeriod,
)


def compute_cumulative_availability(
    current_stock: float,
    inbound_by_period: Sequence[float],
) -> np.ndarray:
    """Compute cumulative stock position: current_stock + cumsum(inbound).

    Shared pure temporal function compatible with forecasting decision engine.
    """
    stock = float(current_stock)
    if not math.isfinite(stock) or stock < 0.0:
        raise ValueError("current_stock must be a finite, non-negative number")
    inbound_arr = np.asarray(inbound_by_period, dtype=float)
    if inbound_arr.size == 0:
        return np.array([stock], dtype=float)
    return stock + np.cumsum(inbound_arr)


def project_availability(
    *,
    company_id: int,
    sku: str,
    reference_date: date,
    initial_stock: PhysicalStockPosition,
    inbounds: Sequence[InboundEntry],
    demand_series: Sequence[DemandPeriod],
    frequency: str = "D",
    variant_sku: Optional[str] = None,
    metadata: Optional[dict[str, Any]] = None,
) -> AvailabilityProjectionResult:
    """Compute a deterministic availability trajectory over a series of periods.

    Convention:
    - Initial stock is the baseline at the start of period 0.
    - Qualified inbounds arriving in a period are included at the start of that period,
      becoming available before the demand of that period is consumed.
    - Unqualified inbounds (e.g. aduana-only per Q01, drafts, cancelled) are strictly
      excluded from the vendable trajectory.
    - Unmet demand is tracked period by period; inventory is bounded at zero (no negative stock).
    - Deficit intervals isolate continuous runs of stockout periods before replenishment arrives.
    """
    if not demand_series:
        raise ValueError("demand_series cannot be empty")

    horizon_periods = len(demand_series)
    qualified_inbounds: list[InboundEntry] = []
    unqualified_inbounds: list[InboundEntry] = []
    has_q01_pending = False

    for entry in inbounds:
        if entry.is_qualified:
            # Must have remaining_quantity or ordered_quantity
            qty = entry.remaining_quantity if entry.remaining_quantity is not None else entry.ordered_quantity
            if qty > 0.0 and entry.milestone_date is not None:
                qualified_inbounds.append(entry)
            else:
                unqualified_inbounds.append(entry)
        else:
            unqualified_inbounds.append(entry)
            if entry.disqualification_reason == DisqualificationReason.Q01_ADUANA_NOT_VENDABLE:
                has_q01_pending = True

    # Map qualified inbounds to periods by milestone_date
    period_inbounds_map: dict[int, list[InboundEntry]] = {
        i: [] for i in range(horizon_periods)
    }
    inbounds_beyond_horizon: list[InboundEntry] = []

    for entry in qualified_inbounds:
        target_date = entry.milestone_date
        assert target_date is not None
        assigned = False
        for p in demand_series:
            if p.start_date <= target_date <= p.end_date:
                period_inbounds_map[p.period_index].append(entry)
                assigned = True
                break
        if not assigned and target_date > demand_series[-1].end_date:
            inbounds_beyond_horizon.append(entry)

    trajectory: list[TrajectoryPeriod] = []
    current_stock = initial_stock.vendable_quantity
    can_calculate_numbers = current_stock is not None
    any_demand_unknown = False

    first_stockout_date: Optional[date] = None
    deficit_intervals: list[tuple[int, int]] = []
    current_deficit_start: Optional[int] = None

    for p in demand_series:
        period_idx = p.period_index
        p_inbounds = tuple(period_inbounds_map[period_idx])
        inbound_qty = sum(
            (e.remaining_quantity if e.remaining_quantity is not None else e.ordered_quantity)
            for e in p_inbounds
        )

        if not can_calculate_numbers or current_stock is None:
            # Cannot calculate numeric stock
            trajectory.append(
                TrajectoryPeriod(
                    period_index=period_idx,
                    start_date=p.start_date,
                    end_date=p.end_date,
                    starting_stock=None,
                    inbound_quantity=inbound_qty,
                    inbounds=p_inbounds,
                    demand_quantity=p.expected_quantity,
                    ending_stock=None,
                    coverage_state=CoverageState.INSUFFICIENT_DATA,
                    unmet_demand=None,
                    deficit_interval=False,
                )
            )
            continue

        start_stock_val = current_stock
        available_at_start = start_stock_val + inbound_qty

        if not p.is_known or p.expected_quantity is None:
            any_demand_unknown = True
            trajectory.append(
                TrajectoryPeriod(
                    period_index=period_idx,
                    start_date=p.start_date,
                    end_date=p.end_date,
                    starting_stock=start_stock_val,
                    inbound_quantity=inbound_qty,
                    inbounds=p_inbounds,
                    demand_quantity=None,
                    ending_stock=None,
                    coverage_state=CoverageState.UNKNOWN,
                    unmet_demand=None,
                    deficit_interval=False,
                )
            )
            # Future stock can no longer be known after an unknown demand period
            current_stock = None
            continue

        demand_qty = p.expected_quantity
        if available_at_start >= demand_qty:
            ending_stock = available_at_start - demand_qty
            unmet = 0.0
            cov_state = CoverageState.COVERED
            is_deficit = False
            # Close deficit interval if one was active
            if current_deficit_start is not None:
                deficit_intervals.append((current_deficit_start, period_idx - 1))
                current_deficit_start = None
        else:
            ending_stock = 0.0
            unmet = demand_qty - available_at_start
            cov_state = CoverageState.DEFICIT
            is_deficit = True
            if first_stockout_date is None:
                first_stockout_date = p.start_date
            if current_deficit_start is None:
                current_deficit_start = period_idx

        trajectory.append(
            TrajectoryPeriod(
                period_index=period_idx,
                start_date=p.start_date,
                end_date=p.end_date,
                starting_stock=start_stock_val,
                inbound_quantity=inbound_qty,
                inbounds=p_inbounds,
                demand_quantity=demand_qty,
                ending_stock=ending_stock,
                coverage_state=cov_state,
                unmet_demand=unmet,
                deficit_interval=is_deficit,
            )
        )
        current_stock = ending_stock

    if current_deficit_start is not None:
        deficit_intervals.append((current_deficit_start, horizon_periods - 1))

    # Determine overall reading state
    if not can_calculate_numbers:
        reading_state = ReadingState.PARTIAL
    elif any_demand_unknown:
        reading_state = ReadingState.PARTIAL
    elif len(qualified_inbounds) == 0 and all(p.is_zero for p in demand_series):
        reading_state = ReadingState.EMPTY_VALID
    else:
        reading_state = ReadingState.SUCCESS

    result_meta = dict(metadata or {})
    if inbounds_beyond_horizon:
        result_meta["inbounds_beyond_horizon_count"] = len(inbounds_beyond_horizon)
        result_meta["inbounds_beyond_horizon_qty"] = sum(
            e.ordered_quantity for e in inbounds_beyond_horizon
        )

    return AvailabilityProjectionResult(
        company_id=company_id,
        sku=sku,
        variant_sku=variant_sku,
        reference_date=reference_date,
        frequency=frequency,
        horizon_periods=horizon_periods,
        reading_state=reading_state,
        initial_stock=initial_stock,
        trajectory=tuple(trajectory),
        deficit_intervals=tuple(deficit_intervals),
        first_stockout_date=first_stockout_date,
        qualified_inbounds=tuple(qualified_inbounds),
        unqualified_inbounds=tuple(unqualified_inbounds),
        q01_pending=has_q01_pending,
        metadata=result_meta,
    )
