"""Tests for the regular and intermittent-demand provider baselines."""

from __future__ import annotations

import numpy as np

from app.modules.forecasting import ForecastEngine, ForecastRequest
from app.modules.forecasting.providers import CrostonSBAProvider, ETSProvider


def test_default_engine_registers_regular_and_intermittent_baselines() -> None:
    assert ForecastEngine().providers == (
        "seasonal_naive",
        "moving_average",
        "ets",
        "croston_sba",
    )


def test_ets_provider_returns_nonnegative_forecast_and_provenance() -> None:
    request = ForecastRequest(
        target=[10, 12, 13, 16, 18, 21, 22, 25, 27, 30],
        horizon=3,
        series_id="SKU-REGULAR",
    )
    result = ETSProvider().forecast(request)

    assert result.provider == "ets"
    assert result.point_forecast.shape == (3,)
    assert np.isfinite(result.point_forecast).all()
    assert np.all(result.point_forecast >= 0)
    assert result.metadata["fit_status"] in {"fitted", "fallback"}


def test_ets_disables_seasonality_when_two_cycles_are_unavailable() -> None:
    request = ForecastRequest(target=[4, 7, 5, 8], horizon=2)
    result = ETSProvider(seasonal="add", seasonal_periods=4).forecast(request)

    assert result.metadata["effective_seasonal_periods"] is None
    assert result.metadata["seasonal_disabled_reason"] == (
        "insufficient_history_for_two_cycles"
    )


def test_croston_sba_handles_sparse_demand_and_negative_adjustments() -> None:
    request = ForecastRequest(
        target=[0, 0, 10, 0, -2, 0, 20, 0],
        horizon=3,
        series_id="SKU-SPARSE",
    )
    result = CrostonSBAProvider(alpha=0.2).forecast(request)

    assert result.provider == "croston_sba"
    assert result.metadata["fit_status"] == "fitted"
    assert result.metadata["positive_periods"] == 2
    assert result.metadata["negative_values_clamped"] == 1
    assert np.isfinite(result.point_forecast).all()
    assert np.all(result.point_forecast >= 0)
    assert np.allclose(result.point_forecast, result.point_forecast[0])


def test_croston_sba_returns_zero_for_history_without_demand() -> None:
    result = CrostonSBAProvider().forecast(ForecastRequest(target=[0, 0, 0], horizon=2))

    assert result.metadata["fit_status"] == "no_positive_demand"
    assert result.point_forecast.tolist() == [0.0, 0.0]
    assert np.all(result.quantile_forecast == 0.0)
