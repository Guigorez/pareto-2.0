"""Retrospective Inventory Policy Simulator (Supply Chain Digital Twin).

Simulates week-by-week historical replenishment under the Pareto Forecast Engine's
(s, S) and (s, Q) policies, proving empirical financial return (ROI), stockout
reduction, and working capital optimization without lookahead bias.
"""

from __future__ import annotations

import dataclasses
from datetime import date
import math
from typing import Any

import numpy as np

from .decision_engine import InventoryPolicy, recommend_purchase
from .schemas import ForecastRequest
from .series import DemandSeries
from .service import ForecastService


@dataclasses.dataclass(frozen=True)
class SimulationWeekResult:
    """Detailed trace of a single simulated week."""

    week_index: int
    week_date: date
    starting_stock: float
    arriving_quantity: float
    available_stock: float
    demand: float
    sales: float
    lost_sales: float
    ending_stock: float
    reorder_point: float
    order_placed: bool
    order_quantity: float
    in_transit: float
    inventory_position: float
    carrying_cost: float
    revenue: float
    lost_revenue: float


@dataclasses.dataclass(frozen=True)
class SimulationSummary:
    """Aggregate financial and supply chain KPIs from a retrospective simulation run."""

    series_id: str
    total_weeks: int
    total_demand: float
    total_sales: float
    total_lost_sales: float
    fill_rate: float
    stockout_weeks: int
    stockout_frequency: float
    average_stock: float
    average_capital_invested: float
    total_orders_placed: int
    total_units_ordered: float
    total_revenue: float
    total_lost_revenue: float
    total_carrying_cost: float
    total_purchase_cost: float
    weekly_trace: tuple[SimulationWeekResult, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "series_id": self.series_id,
            "total_weeks": self.total_weeks,
            "total_demand": self.total_demand,
            "total_sales": self.total_sales,
            "total_lost_sales": self.total_lost_sales,
            "fill_rate": self.fill_rate,
            "stockout_weeks": self.stockout_weeks,
            "stockout_frequency": self.stockout_frequency,
            "average_stock": self.average_stock,
            "average_capital_invested": self.average_capital_invested,
            "total_orders_placed": self.total_orders_placed,
            "total_units_ordered": self.total_units_ordered,
            "total_revenue": self.total_revenue,
            "total_lost_revenue": self.total_lost_revenue,
            "total_carrying_cost": self.total_carrying_cost,
            "total_purchase_cost": self.total_purchase_cost,
        }


class PolicySimulator:
    """Retrospective policy runner executing rolling purchases without lookahead bias."""

    def __init__(self, service: ForecastService | None = None) -> None:
        self.service = service or ForecastService()

    def simulate_series(
        self,
        series: DemandSeries,
        policy: InventoryPolicy,
        sale_price: float,
        *,
        initial_stock: float | None = None,
        warmup_weeks: int = 12,
    ) -> SimulationSummary:
        """Run rolling week-by-week simulation over the series history."""
        if policy.frequency != series.frequency:
            policy = dataclasses.replace(policy, frequency=series.frequency)
        n_total = series.context_length
        if n_total <= warmup_weeks:
            raise ValueError(
                f"History length ({n_total}) must exceed warmup_weeks ({warmup_weeks})"
            )

        uncensored_demand = np.asarray(series.uncensored_values(), dtype=np.float64)
        cost_price = float(policy.cost_price or 0.0)
        sale_price = float(sale_price or cost_price * 1.6)
        weekly_holding_rate = float(policy.holding_rate_annual or 0.20) / 52.0

        lead_time = policy.lead_time_periods
        review_period = policy.review_periods
        protection_horizon = lead_time + review_period

        # Pipeline of pending purchase orders: map of arrival_week_index -> quantity
        pending_orders: dict[int, float] = {}

        # Starting stock at the end of warmup
        current_stock = (
            float(initial_stock)
            if initial_stock is not None
            else float(np.mean(uncensored_demand[:warmup_weeks]) * lead_time)
        )

        trace: list[SimulationWeekResult] = []

        total_demand = 0.0
        total_sales = 0.0
        total_lost_sales = 0.0
        total_revenue = 0.0
        total_lost_revenue = 0.0
        total_carrying_cost = 0.0
        total_orders_placed = 0
        total_units_ordered = 0.0
        stockout_weeks = 0

        # Simulate from warmup_weeks to n_total
        for t in range(warmup_weeks, n_total):
            week_date = series.dates[t]
            actual_demand = float(uncensored_demand[t])
            total_demand += actual_demand

            # 1. Receive incoming purchase orders arriving this week
            arriving_qty = pending_orders.pop(t, 0.0)
            available_stock = current_stock + arriving_qty

            # 2. Check if this is a review week (periodic review cycle)
            is_review_week = (t - warmup_weeks) % review_period == 0
            order_placed = False
            order_qty = 0.0
            reorder_point = 0.0

            # Sum of orders already placed and currently in transit
            in_transit_qty = sum(pending_orders.values())
            inventory_position = available_stock + in_transit_qty

            if is_review_week:
                # Strictly historical training slice (NO lookahead bias)
                historical_slice = uncensored_demand[:t]
                req = ForecastRequest(
                    target=historical_slice,
                    horizon=protection_horizon,
                    series_id=series.series_id,
                    frequency=series.frequency,
                )
                # Use engine's best evidence model
                forecast_res = self.service.engine.forecast(
                    req, provider="adaptive_mean_reversion"
                )

                # Local policy evaluating current position
                local_policy = dataclasses.replace(
                    policy,
                    current_stock=available_stock,
                    inbound_by_period=tuple(
                        pending_orders.get(t + h, 0.0) for h in range(protection_horizon)
                    ),
                )
                recommendation = recommend_purchase(
                    forecast_res,
                    local_policy,
                )
                reorder_point = recommendation.reorder_point

                if recommendation.is_reorder_triggered and recommendation.suggested_quantity > 0:
                    order_placed = True
                    order_qty = recommendation.suggested_quantity
                    arrival_week = t + lead_time
                    pending_orders[arrival_week] = (
                        pending_orders.get(arrival_week, 0.0) + order_qty
                    )
                    total_orders_placed += 1
                    total_units_ordered += order_qty

            # 3. Customer demand occurs
            if available_stock >= actual_demand:
                sales = actual_demand
                lost_sales = 0.0
                ending_stock = available_stock - actual_demand
            else:
                sales = max(available_stock, 0.0)
                lost_sales = actual_demand - sales
                ending_stock = 0.0
                stockout_weeks += 1

            total_sales += sales
            total_lost_sales += lost_sales

            # 4. Financial computations
            rev = sales * sale_price
            lost_rev = lost_sales * sale_price
            carrying = ending_stock * cost_price * weekly_holding_rate

            total_revenue += rev
            total_lost_revenue += lost_rev
            total_carrying_cost += carrying

            current_stock = ending_stock

            trace.append(
                SimulationWeekResult(
                    week_index=t,
                    week_date=week_date,
                    starting_stock=available_stock - arriving_qty,
                    arriving_quantity=arriving_qty,
                    available_stock=available_stock,
                    demand=actual_demand,
                    sales=sales,
                    lost_sales=lost_sales,
                    ending_stock=ending_stock,
                    reorder_point=reorder_point,
                    order_placed=order_placed,
                    order_quantity=order_qty,
                    in_transit=in_transit_qty,
                    inventory_position=inventory_position,
                    carrying_cost=carrying,
                    revenue=rev,
                    lost_revenue=lost_rev,
                )
            )

        simulated_weeks = len(trace)
        avg_stock = float(np.mean([w.ending_stock for w in trace])) if trace else 0.0
        avg_capital = avg_stock * cost_price
        fill_rate = (total_sales / total_demand) if total_demand > 0 else 1.0
        stockout_freq = (stockout_weeks / simulated_weeks) if simulated_weeks > 0 else 0.0
        total_purchase_cost = total_units_ordered * cost_price

        return SimulationSummary(
            series_id=series.series_id,
            total_weeks=simulated_weeks,
            total_demand=total_demand,
            total_sales=total_sales,
            total_lost_sales=total_lost_sales,
            fill_rate=fill_rate,
            stockout_weeks=stockout_weeks,
            stockout_frequency=stockout_freq,
            average_stock=avg_stock,
            average_capital_invested=avg_capital,
            total_orders_placed=total_orders_placed,
            total_units_ordered=total_units_ordered,
            total_revenue=total_revenue,
            total_lost_revenue=total_lost_revenue,
            total_carrying_cost=total_carrying_cost,
            total_purchase_cost=total_purchase_cost,
            weekly_trace=tuple(trace),
        )


__all__ = ["PolicySimulator", "SimulationSummary", "SimulationWeekResult"]
