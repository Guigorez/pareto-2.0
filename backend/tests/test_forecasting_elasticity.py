"""Tests for Econometric Price Elasticity of Demand (PED) Estimation."""

from __future__ import annotations

from datetime import date

import numpy as np
import pytest

from app.modules.forecasting.elasticity import (
    PriceElasticityResult,
    estimate_price_elasticity,
)
from app.modules.forecasting.series import DemandSeries


def test_estimate_price_elasticity_elastic_demand() -> None:
    # Q drops sharply as P increases: ln(Q) = alpha - 2.0 * ln(P)
    # E.g. P = [100, 90, 80, 70, 60], Q = [10, 15, 22, 32, 45]
    prices = (100.0, 90.0, 80.0, 70.0, 60.0)
    quantities = np.array([10.0, 15.0, 22.0, 32.0, 45.0], dtype=np.float64)
    dates = (
        date(2026, 1, 1),
        date(2026, 1, 8),
        date(2026, 1, 15),
        date(2026, 1, 22),
        date(2026, 1, 29),
    )

    series = DemandSeries(
        series_id="SKU-ELASTIC",
        dates=dates,
        values=quantities,
        observed=(True, True, True, True, True),
        prices=prices,
    )

    res = estimate_price_elasticity(series)

    assert isinstance(res, PriceElasticityResult)
    assert res.sku == "SKU-ELASTIC"
    assert res.classification == "elastic"
    assert res.elasticity_coefficient < -1.2
    assert res.r_squared > 0.90
    assert res.sample_size == 5
    assert res.min_historical_price == 60.0
    assert res.max_historical_price == 100.0
    assert res.optimal_promotional_discount_pct == 0.0
    assert "causal" in res.interpretation


def test_estimate_price_elasticity_insufficient_variance() -> None:
    # Price is constant (no variance to estimate slope)
    prices = (100.0, 100.0, 100.0, 100.0, 100.0)
    quantities = np.array([12.0, 15.0, 10.0, 14.0, 11.0], dtype=np.float64)
    dates = (
        date(2026, 1, 1),
        date(2026, 1, 8),
        date(2026, 1, 15),
        date(2026, 1, 22),
        date(2026, 1, 29),
    )

    series = DemandSeries(
        series_id="SKU-CONSTANT-PRICE",
        dates=dates,
        values=quantities,
        observed=(True, True, True, True, True),
        prices=prices,
    )

    res = estimate_price_elasticity(series)

    assert res.classification == "insufficient_variance"
    assert res.elasticity_coefficient == -1.0
    assert res.optimal_promotional_discount_pct == 0.0


def test_estimate_price_elasticity_no_prices_fallback() -> None:
    quantities = np.array([12.0, 15.0, 10.0], dtype=np.float64)
    dates = (
        date(2026, 1, 1),
        date(2026, 1, 8),
        date(2026, 1, 15),
    )

    series = DemandSeries(
        series_id="SKU-NO-PRICE",
        dates=dates,
        values=quantities,
        observed=(True, True, True),
        prices=(),
    )

    res = estimate_price_elasticity(series)

    assert res.classification == "insufficient_data"
    assert res.sample_size == 0
