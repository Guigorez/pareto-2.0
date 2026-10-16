"""Consultative inventory decisions built on top of a forecast distribution.

This module deliberately contains no database writes and no provider-specific
logic.  It converts a forecast into a replenishment signal that can be shown
to a planner for approval; the eventual purchase workflow remains outside the
forecast engine.
"""

from __future__ import annotations

import dataclasses
import math
import statistics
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


ABC_XYZ_SERVICE_LEVEL_MAP: dict[str, float] = {
    "AX": 0.98,
    "AY": 0.95,
    "AZ": 0.95,
    "BX": 0.93,
    "BY": 0.90,
    "BZ": 0.88,
    "CX": 0.88,
    "CY": 0.85,
    "CZ": 0.80,
}

_PERIODS_PER_YEAR: dict[str, float] = {"D": 365.0, "W": 52.0, "M": 12.0}
_FREQUENCY_ALIASES: dict[str, str] = {
    "DAY": "D",
    "DAILY": "D",
    "WEEK": "W",
    "WEEKLY": "W",
    "MONTH": "M",
    "MONTHLY": "M",
}


def _normalize_frequency(frequency: str) -> str:
    normalized = _FREQUENCY_ALIASES.get(str(frequency).strip().upper(), str(frequency).strip().upper())
    if normalized not in _PERIODS_PER_YEAR:
        choices = ", ".join(sorted(_PERIODS_PER_YEAR))
        raise ValueError(f"frequency must be one of {choices}")
    return normalized


@dataclasses.dataclass(frozen=True)
class InventoryPolicy:
    """Inputs required to calculate a replenishment recommendation."""

    current_stock: float
    lead_time_periods: int
    frequency: str = "W"
    review_periods: int = 1
    service_level: float = 0.9
    min_order_quantity: float = 0.0
    order_multiple: float = 1.0
    inbound_by_period: tuple[float, ...] = ()
    cost_price: float = 0.0
    order_fixed_cost: float = 0.0
    holding_rate_annual: float = 0.20
    supplier_id: str | int | None = None
    supplier_name: str | None = None
    min_supplier_order_value: float = 0.0
    abc_class: str | None = None
    xyz_class: str | None = None
    lead_time_std_periods: float = 0.0
    cbm_per_unit: float = 0.0
    weight_kg_per_unit: float = 0.0
    master_box_qty: float = 1.0
    max_coverage_periods: float | None = None

    def __post_init__(self) -> None:
        current_stock = _as_nonnegative_float(self.current_stock, "current_stock")
        frequency = _normalize_frequency(self.frequency)
        min_order = _as_nonnegative_float(self.min_order_quantity, "min_order_quantity")
        multiple = _as_nonnegative_float(self.order_multiple, "order_multiple")
        master_box = _as_nonnegative_float(self.master_box_qty, "master_box_qty")
        cost_price = _as_nonnegative_float(self.cost_price, "cost_price")
        order_cost = _as_nonnegative_float(self.order_fixed_cost, "order_fixed_cost")
        holding_rate = _as_nonnegative_float(
            self.holding_rate_annual, "holding_rate_annual"
        )
        min_supplier_val = _as_nonnegative_float(
            self.min_supplier_order_value, "min_supplier_order_value"
        )
        lt_std = _as_nonnegative_float(
            self.lead_time_std_periods, "lead_time_std_periods"
        )
        cbm_u = _as_nonnegative_float(self.cbm_per_unit, "cbm_per_unit")
        wt_u = _as_nonnegative_float(self.weight_kg_per_unit, "weight_kg_per_unit")
        max_cov = (
            _as_nonnegative_float(self.max_coverage_periods, "max_coverage_periods")
            if self.max_coverage_periods is not None
            else None
        )

        if multiple <= 0.0:
            raise ValueError("order_multiple must be greater than zero")
        if master_box <= 0.0:
            raise ValueError("master_box_qty must be greater than zero")
        if max_cov is not None and max_cov <= 0.0:
            raise ValueError("max_coverage_periods must be greater than zero")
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

        # Dynamically adapt service level if ABC/XYZ classes are specified and service_level is default
        if self.abc_class and self.xyz_class and self.service_level == 0.9:
            quadrant = f"{str(self.abc_class).strip().upper()}{str(self.xyz_class).strip().upper()}"
            if quadrant in ABC_XYZ_SERVICE_LEVEL_MAP:
                service_level = ABC_XYZ_SERVICE_LEVEL_MAP[quadrant]

        if not math.isfinite(service_level) or not 0.0 < service_level < 1.0:
            raise ValueError("service_level must be strictly between 0 and 1")

        inbound = tuple(
            _as_nonnegative_float(value, "inbound_by_period")
            for value in self.inbound_by_period
        )
        object.__setattr__(self, "current_stock", current_stock)
        object.__setattr__(self, "frequency", frequency)
        object.__setattr__(self, "service_level", service_level)
        object.__setattr__(self, "abc_class", str(self.abc_class).strip().upper() if self.abc_class else None)
        object.__setattr__(self, "xyz_class", str(self.xyz_class).strip().upper() if self.xyz_class else None)
        object.__setattr__(self, "lead_time_std_periods", lt_std)
        object.__setattr__(self, "cbm_per_unit", cbm_u)
        object.__setattr__(self, "weight_kg_per_unit", wt_u)
        object.__setattr__(self, "min_order_quantity", min_order)
        object.__setattr__(self, "order_multiple", multiple)
        object.__setattr__(self, "master_box_qty", master_box)
        object.__setattr__(self, "max_coverage_periods", max_cov)
        object.__setattr__(self, "inbound_by_period", inbound)
        object.__setattr__(self, "cost_price", cost_price)
        object.__setattr__(self, "order_fixed_cost", order_cost)
        object.__setattr__(self, "holding_rate_annual", holding_rate)
        object.__setattr__(
            self,
            "supplier_id",
            str(self.supplier_id).strip() if self.supplier_id is not None else None,
        )
        object.__setattr__(
            self,
            "supplier_name",
            str(self.supplier_name).strip() if self.supplier_name is not None else None,
        )
        object.__setattr__(self, "min_supplier_order_value", min_supplier_val)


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
    reorder_point: float = 0.0
    target_stock: float = 0.0
    economic_order_quantity: float | None = None
    cost_price: float = 0.0
    estimated_order_value: float = 0.0
    is_reorder_triggered: bool = False
    supplier_id: str | None = None
    supplier_name: str | None = None
    cbm_total: float = 0.0
    weight_kg_total: float = 0.0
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
            "reorder_point": self.reorder_point,
            "target_stock": self.target_stock,
            "economic_order_quantity": self.economic_order_quantity,
            "cost_price": self.cost_price,
            "estimated_order_value": self.estimated_order_value,
            "is_reorder_triggered": self.is_reorder_triggered,
            "supplier_id": self.supplier_id,
            "supplier_name": self.supplier_name,
            "cbm_total": self.cbm_total,
            "weight_kg_total": self.weight_kg_total,
            "metadata": dict(self.metadata),
        }


@dataclasses.dataclass(frozen=True)
class SupplierOrderRecommendation:
    """Consolidated purchase order recommendation for multiple SKUs from the same supplier."""

    supplier_id: str
    supplier_name: str
    items: tuple[PurchaseRecommendation, ...]
    total_quantity: float
    total_value: float
    min_order_value: float
    meets_minimum_value: bool
    value_deficit: float
    total_cbm: float = 0.0
    total_weight_kg: float = 0.0
    container_type: str = "40_hc"
    container_cbm_capacity: float = 68.0
    container_utilization_pct: float = 0.0
    containers_count: float = 0.0
    containers_required: int = 0
    cbm_deficit_to_fill: float = 0.0
    budget_ceiling: float | None = None
    budget_exceeded: bool = False
    top_up_suggestions: tuple[dict[str, Any], ...] = ()
    metadata: dict[str, Any] = dataclasses.field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "supplier_id": self.supplier_id,
            "supplier_name": self.supplier_name,
            "items": [item.to_dict() for item in self.items],
            "total_quantity": self.total_quantity,
            "total_value": self.total_value,
            "min_order_value": self.min_order_value,
            "meets_minimum_value": self.meets_minimum_value,
            "value_deficit": self.value_deficit,
            "total_cbm": self.total_cbm,
            "total_weight_kg": self.total_weight_kg,
            "container_type": self.container_type,
            "container_cbm_capacity": self.container_cbm_capacity,
            "container_utilization_pct": self.container_utilization_pct,
            "containers_count": self.containers_count,
            "containers_required": self.containers_required,
            "cbm_deficit_to_fill": self.cbm_deficit_to_fill,
            "budget_ceiling": self.budget_ceiling,
            "budget_exceeded": self.budget_exceeded,
            "top_up_suggestions": list(self.top_up_suggestions),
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
    safety_stock = max(service_demand - expected_demand, 0.0)

    # Lead time variance compounding (Silver-Pyke-Peterson stochastic lead time formula)
    # sigma_DL = sqrt(L * sigma_D^2 + D^2 * sigma_L^2)
    if policy.lead_time_std_periods > 0.0 and protection_periods > 0 and expected_demand > 0:
        mu_d = expected_demand / float(protection_periods)
        sigma_d = (
            float(np.std(point[:protection_periods]))
            if protection_periods > 1
            else mu_d * 0.25
        )
        lead_time_val = float(policy.lead_time_periods)
        sigma_lead_time = float(policy.lead_time_std_periods)
        z_factor = float(statistics.NormalDist().inv_cdf(policy.service_level))
        var_fixed = lead_time_val * (sigma_d**2)
        var_stochastic = var_fixed + (mu_d**2) * (sigma_lead_time**2)
        extra_ss = max(
            z_factor * (math.sqrt(var_stochastic) - math.sqrt(var_fixed)), 0.0
        )
        safety_stock += extra_ss
        service_demand += extra_ss

    # Formal Reorder Point (s) and Target Stock (S)
    reorder_point = service_demand
    target_stock = service_demand
    is_reorder_triggered = stock_position <= reorder_point

    # Economic Order Quantity (EOQ) calculation
    mean_period_demand = float(np.mean(point)) if point.size > 0 else 0.0
    periods_per_year = _PERIODS_PER_YEAR[policy.frequency]
    annual_demand = mean_period_demand * periods_per_year
    cost_price = policy.cost_price
    holding_cost_annual = cost_price * policy.holding_rate_annual
    order_fixed_cost = policy.order_fixed_cost

    eoq: float | None = None
    if annual_demand > 0.0 and order_fixed_cost > 0.0 and holding_cost_annual > 0.0:
        eoq = math.sqrt((2.0 * annual_demand * order_fixed_cost) / holding_cost_annual)

    raw_deficit = max(target_stock - stock_position, 0.0)
    if is_reorder_triggered or raw_deficit > 0.0:
        base_qty = max(raw_deficit, eoq if eoq is not None else 0.0)
        suggested_quantity = max(base_qty, policy.min_order_quantity)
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

    estimated_order_value = float(suggested_quantity * cost_price)
    cbm_total = float(suggested_quantity * policy.cbm_per_unit)
    weight_kg_total = float(suggested_quantity * policy.weight_kg_per_unit)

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
        safety_stock=safety_stock,
        stockout_probability=stockout_probability,
        likely_stockout_period=likely_period,
        likely_stockout_date=likely_date,
        requires_approval=suggested_quantity > 0.0,
        reorder_point=reorder_point,
        target_stock=target_stock,
        economic_order_quantity=eoq,
        cost_price=cost_price,
        estimated_order_value=estimated_order_value,
        is_reorder_triggered=is_reorder_triggered,
        supplier_id=str(policy.supplier_id) if policy.supplier_id else None,
        supplier_name=policy.supplier_name,
        cbm_total=cbm_total,
        weight_kg_total=weight_kg_total,
        metadata={
            "requested_protection_periods": requested_protection,
            "insufficient_horizon": insufficient_horizon,
            "service_level": policy.service_level,
            "quantile_interpolation": True,
            "order_multiple": policy.order_multiple,
            "min_order_quantity": policy.min_order_quantity,
            "annual_demand_projected": annual_demand,
            "frequency": policy.frequency,
            "periods_per_year": periods_per_year,
            "order_fixed_cost": order_fixed_cost,
            "holding_rate_annual": policy.holding_rate_annual,
            "lead_time_std_periods": policy.lead_time_std_periods,
            "cbm_per_unit": policy.cbm_per_unit,
            "weight_kg_per_unit": policy.weight_kg_per_unit,
            "master_box_qty": policy.master_box_qty,
            "max_coverage_periods": policy.max_coverage_periods,
        },
    )


def consolidate_supplier_orders(
    recommendations: Sequence[PurchaseRecommendation],
    *,
    supplier_id: str | int | None = None,
    supplier_name: str | None = None,
    min_order_value: float = 0.0,
    container_type: str = "40_hc",
    container_cbm_capacity: float | None = None,
    container_weight_capacity_kg: float | None = None,
    budget_ceiling: float | None = None,
    max_coverage_periods: float | None = None,
) -> SupplierOrderRecommendation:
    """Consolidate multiple SKU purchase recommendations into a supplier order.

    Checks whether total order value meets the supplier minimum order value (MOV)
    and computes container cubage (CBM) and utilization against 40HC/20DRY containers.
    If MOV is not met, generates smart top-up suggestions prioritizing
    high stockout-risk and high-demand SKUs to satisfy the supplier minimum while
    strictly respecting master box quantities, budget ceilings, and maximum inventory coverage.
    """
    if not recommendations:
        raise ValueError("recommendations cannot be empty")

    resolved_sup_id = (
        str(supplier_id).strip()
        if supplier_id is not None
        else (recommendations[0].supplier_id or "UNKNOWN")
    )
    resolved_sup_name = (
        str(supplier_name).strip()
        if supplier_name is not None
        else (recommendations[0].supplier_name or f"Supplier-{resolved_sup_id}")
    )
    mov = _as_nonnegative_float(min_order_value, "min_order_value")
    budget_limit = (
        _as_nonnegative_float(budget_ceiling, "budget_ceiling")
        if budget_ceiling is not None
        else None
    )
    max_cov_limit = (
        _as_nonnegative_float(max_coverage_periods, "max_coverage_periods")
        if max_coverage_periods is not None
        else None
    )

    total_qty = sum(r.suggested_quantity for r in recommendations)
    total_val = sum(r.estimated_order_value for r in recommendations)
    meets_min = total_val >= mov
    deficit = max(mov - total_val, 0.0)

    # Container Cubage (CBM) and utilization
    if not str(container_type).strip():
        raise ValueError("container_type cannot be empty")
    cbm_cap = (
        float(container_cbm_capacity)
        if container_cbm_capacity is not None and container_cbm_capacity > 0.0
        else (68.0 if container_type == "40_hc" else 33.0)
    )
    total_cbm = float(sum(getattr(r, "cbm_total", 0.0) for r in recommendations))
    total_weight = float(
        sum(getattr(r, "weight_kg_total", 0.0) for r in recommendations)
    )
    if container_weight_capacity_kg is not None and container_weight_capacity_kg <= 0.0:
        raise ValueError("container_weight_capacity_kg must be greater than zero")
    utilization_pct = (total_cbm / cbm_cap * 100.0) if cbm_cap > 0.0 else 0.0
    containers_count = total_cbm / cbm_cap if cbm_cap > 0.0 else 0.0
    containers_required = math.ceil(total_cbm / cbm_cap) if total_cbm > 0.0 else 0
    rem = total_cbm % cbm_cap if cbm_cap > 0.0 else 0.0
    cbm_deficit = (cbm_cap - rem) if rem > 1e-4 else 0.0

    top_ups: list[dict[str, Any]] = []
    if deficit > 0.0:
        candidates = [
            r
            for r in recommendations
            if r.cost_price > 0.0 and r.suggested_quantity > 0.0
        ]
        candidates.sort(
            key=lambda r: (r.stockout_probability, r.expected_demand),
            reverse=True,
        )
        remaining_deficit = deficit
        projected_cbm = total_cbm
        projected_weight = total_weight
        for item in candidates:
            if remaining_deficit <= 0.0:
                break
            unit_cost = item.cost_price
            order_multiple = float(item.metadata.get("order_multiple", 1.0) or 1.0)
            master_box_qty = float(item.metadata.get("master_box_qty", 1.0) or 1.0)
            pack_size = max(master_box_qty, order_multiple)
            if pack_size <= 0.0:
                pack_size = 1.0

            # 1. Base units needed to cover remaining deficit
            units_needed = (
                math.ceil(remaining_deficit / unit_cost / pack_size)
                * pack_size
            )

            # 2. Maximum inventory coverage constraint (Gate 5)
            item_max_cov = item.metadata.get("max_coverage_periods")
            effective_max_cov = max_cov_limit
            if item_max_cov is not None:
                item_max_cov_val = float(item_max_cov)
                effective_max_cov = (
                    min(effective_max_cov, item_max_cov_val)
                    if effective_max_cov is not None
                    else item_max_cov_val
                )

            if effective_max_cov is not None and effective_max_cov > 0.0:
                prot_periods = max(item.protection_periods, 1)
                periodic_burn = item.expected_demand / float(prot_periods)
                if periodic_burn > 0.0:
                    current_held = item.current_stock + item.suggested_quantity
                    max_allowed_stock = effective_max_cov * periodic_burn
                    max_by_cov = max(max_allowed_stock - current_held, 0.0)
                    max_by_cov_pack = math.floor(max_by_cov / pack_size) * pack_size
                    units_needed = min(units_needed, max(max_by_cov_pack, 0.0))
                else:
                    units_needed = 0.0

            # 3. Budget ceiling constraint (Gate 5)
            if budget_limit is not None:
                current_projected_total = total_val + (deficit - remaining_deficit)
                available_budget = max(budget_limit - current_projected_total, 0.0)
                max_by_budget = math.floor(available_budget / unit_cost / pack_size) * pack_size
                units_needed = min(units_needed, max(max_by_budget, 0.0))

            # 4. Container CBM constraint
            cbm_per_unit = float(item.metadata.get("cbm_per_unit", 0.0) or 0.0)
            weight_per_unit = float(item.metadata.get("weight_kg_per_unit", 0.0) or 0.0)
            if cbm_per_unit <= 0.0:
                cbm_per_unit = (
                    item.cbm_total / item.suggested_quantity
                    if item.suggested_quantity > 0.0
                    else 0.0
                )
            if weight_per_unit <= 0.0:
                weight_per_unit = (
                    item.weight_kg_total / item.suggested_quantity
                    if item.suggested_quantity > 0.0
                    else 0.0
                )
            available_cbm = max(cbm_cap - projected_cbm, 0.0)
            if cbm_per_unit > 0.0:
                max_by_cbm = math.floor(available_cbm / cbm_per_unit / pack_size) * pack_size
                units_needed = min(units_needed, max(max_by_cbm, 0.0))

            # 5. Container weight constraint
            if (
                container_weight_capacity_kg is not None
                and weight_per_unit > 0.0
            ):
                available_weight = max(container_weight_capacity_kg - projected_weight, 0.0)
                max_by_weight = math.floor(available_weight / weight_per_unit / pack_size) * pack_size
                units_needed = min(units_needed, max(max_by_weight, 0.0))

            if units_needed <= 0.0:
                continue

            added_val = units_needed * unit_cost
            projected_cbm += units_needed * cbm_per_unit
            projected_weight += units_needed * weight_per_unit
            boxes_count = int(units_needed / pack_size) if pack_size > 0.0 else int(units_needed)
            reason = (
                f"Top-up de {int(units_needed)} un ({boxes_count} caixas master de {int(pack_size)} un) "
                f"para cobrir MOV respeitando restrições de CBM, peso, budget e cobertura máxima."
            )
            top_ups.append(
                {
                    "series_id": item.series_id,
                    "cost_price": unit_cost,
                    "current_suggested_quantity": item.suggested_quantity,
                    "top_up_quantity": float(units_needed),
                    "new_suggested_quantity": float(
                        item.suggested_quantity + units_needed
                    ),
                    "additional_value": float(added_val),
                    "additional_cbm": float(units_needed * cbm_per_unit),
                    "additional_weight_kg": float(units_needed * weight_per_unit),
                    "master_box_qty": float(pack_size),
                    "reason": reason,
                }
            )
            remaining_deficit -= added_val

    final_total_value = total_val + sum(t["additional_value"] for t in top_ups)
    budget_exceeded = (final_total_value > budget_limit) if budget_limit is not None else False

    return SupplierOrderRecommendation(
        supplier_id=resolved_sup_id,
        supplier_name=resolved_sup_name,
        items=tuple(recommendations),
        total_quantity=float(total_qty),
        total_value=float(total_val),
        min_order_value=mov,
        meets_minimum_value=meets_min,
        value_deficit=float(deficit),
        total_cbm=total_cbm,
        total_weight_kg=total_weight,
        container_type=container_type,
        container_cbm_capacity=cbm_cap,
        container_utilization_pct=round(utilization_pct, 2),
        containers_count=round(containers_count, 3),
        containers_required=containers_required,
        cbm_deficit_to_fill=round(cbm_deficit, 2),
        budget_ceiling=budget_limit,
        budget_exceeded=budget_exceeded,
        top_up_suggestions=tuple(top_ups),
        metadata={
            "sku_count": len(recommendations),
            "ordered_skus": sum(r.suggested_quantity > 0 for r in recommendations),
            "container_type": container_type,
            "container_cbm_capacity": cbm_cap,
            "budget_ceiling": budget_limit,
            "max_coverage_periods": max_cov_limit,
        },
    )


__all__ = [
    "InventoryPolicy",
    "PurchaseRecommendation",
    "SupplierOrderRecommendation",
    "consolidate_supplier_orders",
    "recommend_purchase",
]
