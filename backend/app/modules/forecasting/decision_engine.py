"""Consultative inventory decisions built on top of a forecast distribution.

This module deliberately contains no database writes and no provider-specific
logic.  It converts a forecast into a replenishment signal that can be shown
to a planner for approval; the eventual purchase workflow remains outside the
forecast engine.
"""

from __future__ import annotations

import dataclasses
import math
from collections.abc import Sequence
from datetime import date
from typing import Any

import numpy as np

from .schemas import ForecastResult


def _as_nonnegative_float(value: float, field: str) -> float:
    try:
        normalized = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{field} must be numeric") from exc
    if not math.isfinite(normalized) or normalized < 0.0:
        raise ValueError(f"{field} must be finite and non-negative")
    return normalized


@dataclasses.dataclass(frozen=True)
class InventoryPolicy:
    """Inputs required to calculate a replenishment recommendation."""

    current_stock: float
    lead_time_periods: int
    review_periods: int = 1
    service_level: float = 0.9
    min_order_quantity: float = 0.0
    order_multiple: float = 1.0
    inbound_by_period: tuple[float, ...] = ()

    def __post_init__(self) -> None:
        current_stock = _as_nonnegative_float(self.current_stock, "current_stock")
        min_order = _as_nonnegative_float(self.min_order_quantity, "min_order_quantity")
        multiple = _as_nonnegative_float(self.order_multiple, "order_multiple")
        if multiple <= 0.0:
            raise ValueError("order_multiple must be greater than zero")
        if (
            not isinstance(self.lead_time_periods, int)
            or isinstance(self.lead_time_periods, bool)
            or self.lead_time_periods < 0
        ):
            raise ValueError("lead_time_periods must be a non-negative integer")
        if (
            not isinstance(self.review_periods, int)
            or isinstance(self.review_periods, bool)
            or self.review_periods <= 0
        ):
            raise ValueError("review_periods must be a positive integer")
        try:
            service_level = float(self.service_level)
        except (TypeError, ValueError) as exc:
            raise ValueError("service_level must be numeric") from exc
        if not math.isfinite(service_level) or not 0.0 < service_level < 1.0:
            raise ValueError("service_level must be strictly between 0 and 1")

        inbound = tuple(
            _as_nonnegative_float(value, "inbound_by_period")
            for value in self.inbound_by_period
        )
        object.__setattr__(self, "current_stock", current_stock)
        object.__setattr__(self, "service_level", service_level)
        object.__setattr__(self, "min_order_quantity", min_order)
        object.__setattr__(self, "order_multiple", multiple)
        object.__setattr__(self, "inbound_by_period", inbound)


@dataclasses.dataclass(frozen=True)
class PurchaseRecommendation:
    """A planner-facing, non-persistent replenishment recommendation."""

    series_id: str | None
    provider: str
    status: str
    suggested_quantity: float
    current_stock: float
    inbound_quantity: float
    stock_position: float
    protection_periods: int
    expected_demand: float
    service_level_demand: float
    safety_stock: float
    stockout_probability: float
    likely_stockout_period: int | None
    likely_stockout_date: date | None
    requires_approval: bool
    metadata: dict[str, Any] = dataclasses.field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.status not in {"covered", "order_recommended", "insufficient_horizon"}:
            raise ValueError("unsupported purchase recommendation status")
        if self.suggested_quantity < 0.0:
            raise ValueError("suggested_quantity cannot be negative")
        if not 0.0 <= self.stockout_probability <= 1.0:
            raise ValueError("stockout_probability must be between 0 and 1")
        object.__setattr__(self, "metadata", dict(self.metadata))

    def to_dict(self) -> dict[str, Any]:
        return {
            "series_id": self.series_id,
            "provider": self.provider,
            "status": self.status,
            "suggested_quantity": self.suggested_quantity,
            "current_stock": self.current_stock,
            "inbound_quantity": self.inbound_quantity,
            "stock_position": self.stock_position,
            "protection_periods": self.protection_periods,
            "expected_demand": self.expected_demand,
            "service_level_demand": self.service_level_demand,
            "safety_stock": self.safety_stock,
            "stockout_probability": self.stockout_probability,
            "likely_stockout_period": self.likely_stockout_period,
            "likely_stockout_date": (
                self.likely_stockout_date.isoformat()
                if self.likely_stockout_date
                else None
            ),
            "requires_approval": self.requires_approval,
            "metadata": dict(self.metadata),
        }


def _quantile_at(result: ForecastResult, level: float) -> np.ndarray:
    """Interpolate a requested service quantile from the provider output."""

    levels = np.asarray(result.quantile_levels, dtype=float)
    values = np.asarray(result.quantile_forecast, dtype=float)
    clipped_level = min(max(level, float(levels[0])), float(levels[-1]))
    return np.asarray(
        [
            np.interp(clipped_level, levels, values[index])
            for index in range(result.horizon)
        ],
        dtype=float,
    )


def _stockout_probability(
    result: ForecastResult,
    available_by_period: np.ndarray,
    protection_periods: int,
) -> tuple[float, int | None]:
    """Approximate cumulative stockout probability from forecast quantiles."""

    levels = np.asarray(result.quantile_levels, dtype=float)
    cumulative_quantiles = np.cumsum(result.quantile_forecast, axis=0)
    probabilities: list[float] = []
    likely_period: int | None = None
    median = _quantile_at(result, 0.5)

    for index in range(protection_periods):
        available = available_by_period[index]
        cumulative = cumulative_quantiles[index]
        if available < cumulative[0]:
            probability = 1.0
        elif available >= cumulative[-1]:
            probability = 0.0
        else:
            # Demand quantiles are monotonic by contract.  Interpolate the
            # CDF between the two surrounding forecast levels.
            probability = 1.0 - float(np.interp(available, cumulative, levels))
        probabilities.append(min(max(probability, 0.0), 1.0))
        if likely_period is None and np.cumsum(median)[index] > available:
            likely_period = index + 1

    return (max(probabilities, default=0.0), likely_period)


def recommend_purchase(
    result: ForecastResult,
    policy: InventoryPolicy,
    *,
    future_dates: Sequence[date] | None = None,
) -> PurchaseRecommendation:
    """Convert a forecast distribution into an auditable replenishment signal.

    The protection window is lead time plus review time.  Inbound quantities
    arriving inside that window reduce the order requirement.  The service
    quantile is interpolated from the provider output and rounded up to the
    configured MOQ/multiple.  If the forecast horizon is shorter than the
    protection window, the recommendation is explicitly flagged rather than
    pretending that the tail is covered.
    """

    if future_dates is not None and len(future_dates) != result.horizon:
        raise ValueError("future_dates must match forecast horizon")
    if policy.inbound_by_period and len(policy.inbound_by_period) > result.horizon:
        raise ValueError("inbound_by_period cannot exceed forecast horizon")

    requested_protection = policy.lead_time_periods + policy.review_periods
    protection_periods = min(requested_protection, result.horizon)
    insufficient_horizon = protection_periods < requested_protection
    inbound = np.zeros(result.horizon, dtype=float)
    if policy.inbound_by_period:
        inbound[: len(policy.inbound_by_period)] = policy.inbound_by_period
    available = policy.current_stock + np.cumsum(inbound)

    point = np.maximum(np.asarray(result.point_forecast, dtype=float), 0.0)
    service_quantile = np.maximum(_quantile_at(result, policy.service_level), 0.0)
    expected_demand = float(np.sum(point[:protection_periods]))
    service_demand = float(np.sum(service_quantile[:protection_periods]))
    inbound_quantity = float(np.sum(inbound[:protection_periods]))
    stock_position = policy.current_stock + inbound_quantity
    raw_quantity = max(service_demand - stock_position, 0.0)
    if raw_quantity > 0.0:
        suggested_quantity = max(raw_quantity, policy.min_order_quantity)
        suggested_quantity = (
            math.ceil(suggested_quantity / policy.order_multiple - 1e-12)
            * policy.order_multiple
        )
    else:
        suggested_quantity = 0.0

    stockout_probability, likely_period = _stockout_probability(
        result,
        available,
        protection_periods,
    )
    likely_date = (
        future_dates[likely_period - 1]
        if likely_period is not None and future_dates is not None
        else None
    )
    status = "order_recommended" if suggested_quantity > 0.0 else "covered"
    if insufficient_horizon:
        status = "insufficient_horizon"

    return PurchaseRecommendation(
        series_id=result.series_id,
        provider=result.provider,
        status=status,
        suggested_quantity=float(suggested_quantity),
        current_stock=policy.current_stock,
        inbound_quantity=inbound_quantity,
        stock_position=stock_position,
        protection_periods=protection_periods,
        expected_demand=expected_demand,
        service_level_demand=service_demand,
        safety_stock=max(service_demand - expected_demand, 0.0),
        stockout_probability=stockout_probability,
        likely_stockout_period=likely_period,
        likely_stockout_date=likely_date,
        requires_approval=suggested_quantity > 0.0,
        metadata={
            "requested_protection_periods": requested_protection,
            "insufficient_horizon": insufficient_horizon,
            "service_level": policy.service_level,
            "quantile_interpolation": True,
            "order_multiple": policy.order_multiple,
            "min_order_quantity": policy.min_order_quantity,
        },
    )


__all__ = ["InventoryPolicy", "PurchaseRecommendation", "recommend_purchase"]
