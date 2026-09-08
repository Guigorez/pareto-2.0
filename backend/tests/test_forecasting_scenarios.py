from datetime import date, timedelta
from unittest.mock import AsyncMock, patch

import numpy as np
import pytest

from app.modules.forecasting.api_schemas import (
    PlannedPromotionPayload,
    PromotionalScenarioRequest,
)
from app.modules.forecasting.router import simulate_promotional_scenario
from app.modules.forecasting.series import DemandSeries


def _create_synthetic_series(sku: str, weekly_demand: float = 20.0, price: float = 100.0) -> DemandSeries:
    start = date(2025, 1, 1)
    dates = tuple(start + timedelta(days=7 * i) for i in range(52))
    values = np.full(52, weekly_demand, dtype=np.float64)
    observed = (True,) * 52
    prices = (price,) * 52
    return DemandSeries(
        series_id=sku,
        dates=dates,
        values=values,
        observed=observed,
        frequency="W",
        prices=prices,
    )


@pytest.mark.asyncio
async def test_simulate_promotional_scenario_calculates_margin_and_lift():
    """Verify promo lift, revenue and margin calculations over a 12-week horizon."""
    series = _create_synthetic_series("TEST-SKU-PROMO", weekly_demand=20.0, price=100.0)

    request_mock = AsyncMock()
    request_mock.state.company = {"id": 1}

    payload = PromotionalScenarioRequest(
        sku="TEST-SKU-PROMO",
        company_id=1,
        start_date=date(2025, 1, 1),
        end_date=date(2025, 12, 31),
        horizon=12,
        promotions=[
            PlannedPromotionPayload(
                name="Black Friday",
                period_start=2,
                duration_periods=2,
                expected_lift=2.0,
                discount_percentage=0.20,
            )
        ],
        current_stock=500.0,
        inbound_by_period=(0.0,) * 12,
        lead_time_weeks=4,
        service_level=0.9,
        cost_price=50.0,
        selling_price=100.0,
    )

    with patch(
        "app.modules.forecasting.router.forecast_service.load_series",
        new=AsyncMock(return_value=series),
    ):
        response = await simulate_promotional_scenario(payload, request_mock)

    assert response.sku == "TEST-SKU-PROMO"
    assert response.horizon == 12
    assert response.promo_total_demand > response.base_total_demand
    assert response.incremental_demand_units > 0
    assert response.estimated_revenue_promo > 0
    assert response.estimated_margin_promo > 0
    # Stock of 500 is plenty for ~260 total demand, so no stockout
    assert response.stockout_risk_flag is False
    assert response.stockout_week_index is None
    assert response.timeline[2].has_active_promotion is True
    assert response.timeline[2].lift_factor >= 1.5


@pytest.mark.asyncio
async def test_simulate_promotional_scenario_detects_stockout_risk():
    """Verify that a promo demand surge with low inventory triggers stockout_risk_flag."""
    series = _create_synthetic_series("TEST-SKU-STOCKOUT", weekly_demand=30.0, price=80.0)

    request_mock = AsyncMock()
    request_mock.state.company = {"id": 1}

    # Only 40 units in stock with 30 units/week baseline and 2.5x promo surge!
    payload = PromotionalScenarioRequest(
        sku="TEST-SKU-STOCKOUT",
        company_id=1,
        start_date=date(2025, 1, 1),
        end_date=date(2025, 12, 31),
        horizon=6,
        promotions=[
            PlannedPromotionPayload(
                name="Mega Queima",
                period_start=0,
                duration_periods=2,
                expected_lift=2.5,
                discount_percentage=0.15,
            )
        ],
        current_stock=40.0,
        inbound_by_period=(0.0,) * 6,
        lead_time_weeks=4,
        service_level=0.9,
        cost_price=40.0,
        selling_price=80.0,
    )

    with patch(
        "app.modules.forecasting.router.forecast_service.load_series",
        new=AsyncMock(return_value=series),
    ):
        response = await simulate_promotional_scenario(payload, request_mock)

    assert response.stockout_risk_flag is True
    assert response.stockout_week_index is not None
    assert response.stockout_week_index <= 1
    assert response.timeline[response.stockout_week_index].is_stockout is True
