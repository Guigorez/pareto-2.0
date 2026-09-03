"""Tests for the consultative replenishment calculation."""

from __future__ import annotations

from datetime import date, timedelta

import numpy as np
import pytest

from app.modules.forecasting import (
    ForecastResult,
    InventoryPolicy,
    recommend_purchase,
)


def _fixed_result() -> ForecastResult:
    quantiles = np.asarray([[8.0, 10.0, 12.0]] * 4)
    return ForecastResult(
        provider="test_provider",
        model_version="test-1",
        series_id="SKU-1",
        horizon=4,
        point_forecast=np.asarray([10.0] * 4),
        quantile_levels=(0.1, 0.5, 0.9),
        quantile_forecast=quantiles,
    )


def test_recommend_purchase_uses_service_quantile_and_rounds_to_logistics() -> None:
    result = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(
            current_stock=15,
            lead_time_periods=2,
            review_periods=1,
            service_level=0.9,
            min_order_quantity=10,
            order_multiple=5,
            inbound_by_period=(0, 5, 0),
        ),
        future_dates=[date(2026, 9, 7) + timedelta(weeks=index) for index in range(4)],
    )

    assert result.status == "order_recommended"
    assert result.protection_periods == 3
    assert result.expected_demand == pytest.approx(30.0)
    assert result.service_level_demand == pytest.approx(36.0)
    assert result.stock_position == pytest.approx(20.0)
    assert result.suggested_quantity == pytest.approx(20.0)
    assert result.safety_stock == pytest.approx(6.0)
    assert result.stockout_probability == pytest.approx(1.0)
    assert result.likely_stockout_period == 3
    assert result.likely_stockout_date == date(2026, 9, 21)
    assert result.requires_approval is True
    assert result.to_dict()["likely_stockout_date"] == "2026-09-21"


def test_recommend_purchase_reports_covered_stock_without_order() -> None:
    result = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(current_stock=100, lead_time_periods=1),
    )

    assert result.status == "covered"
    assert result.suggested_quantity == 0.0
    assert result.requires_approval is False
    assert result.stockout_probability == 0.0
    assert result.likely_stockout_period is None


def test_recommend_purchase_flags_horizon_that_does_not_cover_lead_time() -> None:
    result = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(current_stock=0, lead_time_periods=6, review_periods=1),
    )

    assert result.status == "insufficient_horizon"
    assert result.metadata["requested_protection_periods"] == 7
    assert result.metadata["insufficient_horizon"] is True


def test_inventory_policy_and_recommendation_validate_operational_inputs() -> None:
    with pytest.raises(ValueError, match="order_multiple"):
        InventoryPolicy(current_stock=1, lead_time_periods=1, order_multiple=0)

    with pytest.raises(ValueError, match="inbound_by_period"):
        recommend_purchase(
            _fixed_result(),
            InventoryPolicy(
                current_stock=1,
                lead_time_periods=1,
                inbound_by_period=(1, 2, 3, 4, 5),
            ),
        )

    with pytest.raises(ValueError, match="future_dates"):
        recommend_purchase(
            _fixed_result(),
            InventoryPolicy(current_stock=1, lead_time_periods=1),
            future_dates=[date(2026, 9, 7)],
        )
