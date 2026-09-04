"""Tests for the regular and intermittent-demand provider baselines."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

import numpy as np
import pytest

from app.modules.forecasting import ForecastEngine, ForecastRequest
from app.modules.forecasting.calendar import build_retail_calendar_covariates
from app.modules.forecasting.providers import (
    CrostonSBAProvider,
    ETSProvider,
    RidgeARXProvider,
    SeasonalNaiveProvider,
    TimesFMProvider,
)


def test_default_engine_registers_regular_and_intermittent_baselines() -> None:
    assert ForecastEngine().providers == (
        "seasonal_naive",
        "moving_average",
        "ets",
        "croston_sba",
        "ridge_arx",
        "adaptive_mean_reversion",
        "timesfm_2_5",
        "timesfm_3_research",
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


def test_seasonal_naive_infers_seasonality_from_frequency_or_override() -> None:
    weekly_target = [float(i % 13) for i in range(52)]
    req_weekly = ForecastRequest(target=weekly_target, horizon=4, frequency="W")
    res_weekly = SeasonalNaiveProvider().forecast(req_weekly)
    assert res_weekly.metadata["seasonal_periods"] == 13

    req_override = ForecastRequest(
        target=weekly_target, horizon=4, frequency="W", seasonal_period=4
    )
    res_override = SeasonalNaiveProvider().forecast(req_override)
    assert res_override.metadata["seasonal_periods"] == 4


def test_ridge_arx_forecasts_with_and_without_covariates() -> None:
    history = [10.0 + 2.0 * (i % 4) for i in range(20)]
    req_univariate = ForecastRequest(
        target=history,
        horizon=4,
        series_id="SKU-ARX-1",
    )
    res_univariate = RidgeARXProvider().forecast(req_univariate)
    assert res_univariate.provider == "ridge_arx"
    assert res_univariate.point_forecast.shape == (4,)
    assert np.all(res_univariate.point_forecast >= 0.0)
    assert res_univariate.metadata["model"] == "ridge_arx"
    assert res_univariate.metadata["has_covariates"] is False

    prices = {"relative_price": [1.2 if i % 2 == 0 else 0.8 for i in range(20)]}
    req_multivariate = ForecastRequest(
        target=history,
        horizon=4,
        series_id="SKU-ARX-2",
        past_covariates=prices,
    )
    res_multivariate = RidgeARXProvider().forecast(req_multivariate)
    assert res_multivariate.provider == "ridge_arx"
    assert res_multivariate.metadata["has_covariates"] is True
    assert res_multivariate.metadata["n_past_covariates"] == 1
    assert res_multivariate.metadata["n_future_covariates"] == 0
    assert np.all(res_multivariate.point_forecast >= 0.0)


def test_ridge_arx_forecasts_with_future_covariates() -> None:
    history = [10.0 for _ in range(20)]
    # Target horizon 4 periods. Inject a massive retail event peak at future step 2
    event_cov = [0.0] * 20 + [0.0, 0.0, 1.0, 0.0]
    req = ForecastRequest(
        target=history,
        horizon=4,
        series_id="SKU-FUT-1",
        future_covariates={"retail_peak": event_cov},
    )
    res = RidgeARXProvider(alpha=0.1).forecast(req)
    assert res.provider == "ridge_arx"
    assert res.metadata["has_covariates"] is True
    assert res.metadata["n_future_covariates"] == 1
    assert res.point_forecast.shape == (4,)
    assert np.all(res.point_forecast >= 0.0)


def test_retail_calendar_covariates_generates_brazilian_events() -> None:
    from datetime import date

    # Generate 52 weeks of 2026 starting in January
    dates = [date(2026, 1, 5) + timedelta(weeks=i) for i in range(52)]
    covs = build_retail_calendar_covariates(dates, horizon=4)

    assert "retail_event_intensity" in covs
    assert "is_holiday_week" in covs
    assert "seasonality_sin" in covs
    assert "seasonality_cos" in covs

    # Length must be context + horizon = 52 + 4 = 56
    assert len(covs["retail_event_intensity"]) == 56
    assert len(covs["is_holiday_week"]) == 56

    # Black Friday in 2026 is Nov 27th (approx week 47/48). Peak intensity should be 1.0
    intensities = covs["retail_event_intensity"]
    assert max(intensities) == 1.0

    # Ensure harmonic values are bounded in [-1, 1]
    assert all(-1.0 <= val <= 1.0 for val in covs["seasonality_sin"])
    assert all(-1.0 <= val <= 1.0 for val in covs["seasonality_cos"])


def test_timesfm_provider_diagnostic_and_mock_execution() -> None:
    class MockTimesFMModel:
        def forecast(self, horizon: int, inputs: list[Any]) -> tuple[Any, Any]:
            point = np.asarray([[15.0] * horizon])
            quantiles = np.asarray([[[12.0 + q] * 9 for q in range(horizon)]])
            return point, quantiles

    req = ForecastRequest(
        target=[10.0, 12.0, 14.0, 16.0],
        horizon=3,
        series_id="SKU-TFM",
    )

    # 1. Missing weights are explicit; no statistical result is mislabeled.
    provider_fallback = TimesFMProvider(
        variant="timesfm_3_research", model_instance=None
    )
    with pytest.raises(RuntimeError, match="unavailable"):
        provider_fallback.forecast(req)
    assert provider_fallback.describe()["status"] == "unavailable"

    # 2. Execution when model instance is provided
    mock_model = MockTimesFMModel()
    provider_active = TimesFMProvider(variant="timesfm_2_5", model_instance=mock_model)
    res_active = provider_active.forecast(req)
    assert res_active.provider == "timesfm_2_5"
    assert res_active.metadata["commercial_use_restricted"] is False
    assert res_active.metadata["runtime_status"] == "active_foundation_model"
    assert res_active.point_forecast.tolist() == [15.0, 15.0, 15.0]
    assert res_active.quantile_forecast.shape == (3, 9)
    assert provider_active.describe()["status"] == "ready"

    class MockTimesFM3Output:
        forecast = np.asarray([21.0, 22.0, 23.0])
        quantiles = np.asarray(
            [[18.0 + q for q in range(9)] for _ in range(3)]
        )

    class MockTimesFM3Model:
        def predict(
            self,
            *,
            context: np.ndarray,
            horizon: int,
            ts_id: str | None,
            return_quantiles: bool,
            make_positive: bool,
        ) -> MockTimesFM3Output:
            assert context.shape == (4,)
            assert horizon == 3
            assert ts_id == "SKU-TFM"
            assert return_quantiles is True
            assert make_positive is True
            return MockTimesFM3Output()

    provider_tfm3 = TimesFMProvider(
        variant="timesfm_3_research", model_instance=MockTimesFM3Model()
    )
    res_tfm3 = provider_tfm3.forecast(req)
    assert res_tfm3.point_forecast.tolist() == [21.0, 22.0, 23.0]
    assert res_tfm3.quantile_forecast.shape == (3, 9)


def test_adaptive_mean_reversion_provider() -> None:
    from app.modules.forecasting import AdaptiveMeanReversionProvider

    provider = AdaptiveMeanReversionProvider(anchor_window=6, decay_rate=0.5)

    # 1. Continuous series with promo shock (spikes to 80 then must decay to median ~20)
    history_continuous = [20.0, 22.0, 19.0, 21.0, 20.0, 80.0]
    req_cont = ForecastRequest(
        target=history_continuous,
        horizon=4,
        series_id="SKU-PROMO",
    )
    res_cont = provider.forecast(req_cont)
    assert res_cont.provider == "adaptive_mean_reversion"
    assert res_cont.metadata["regime"] == "mean_reversion_decay"
    # Verify monotonic decay towards median anchor
    assert res_cont.point_forecast[0] > res_cont.point_forecast[1] > res_cont.point_forecast[2]
    assert res_cont.point_forecast[-1] < 35.0  # Decayed back to near baseline

    # 2. Intermittent series with frequent zeros -> routes to Croston SBA
    history_sparse = [0.0, 10.0, 0.0, 0.0, 15.0, 0.0, 0.0, 20.0, 0.0, 0.0]
    req_sparse = ForecastRequest(
        target=history_sparse,
        horizon=3,
        series_id="SKU-SPARSE",
    )
    res_sparse = provider.forecast(req_sparse)
    assert res_sparse.metadata["regime"] == "intermittent_croston_sba"
    assert res_sparse.point_forecast.shape == (3,)
    assert all(val >= 0.0 for val in res_sparse.point_forecast)
