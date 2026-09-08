"""Fast deterministic regression benchmark across all baseline models (Gate 3 & Gate 8).

Validates that all production statistical, econometric, and adaptive baseline models
run without degradation across multiple demand patterns (trend, seasonal, intermittent).
"""

from __future__ import annotations

import math
import numpy as np
import pytest

from app.modules.forecasting.providers import (
    AdaptiveMeanReversionProvider,
    CrostonSBAProvider,
    ETSProvider,
    MovingAverageProvider,
    RidgeARXProvider,
    SeasonalNaiveProvider,
)
from app.modules.forecasting.selection import compare_providers


def _generate_synthetic_benchmark_suite() -> dict[str, np.ndarray]:
    """Generate deterministic synthetic demand series with known patterns."""
    np.random.seed(42)
    n = 36  # 36 periods (e.g. weeks)

    # 1. Clear Seasonality: period 4
    seasonal = np.array([20.0, 50.0, 80.0, 30.0] * 9)

    # 2. Linear Trend with slight noise
    t = np.arange(n, dtype=float)
    trend = 15.0 + 1.2 * t + np.sin(t)

    # 3. Intermittent Demand (Croston-type pattern with sporadic zeros)
    intermittent = np.zeros(n, dtype=float)
    demand_indices = [2, 5, 8, 11, 15, 19, 23, 27, 30, 34]
    for idx in demand_indices:
        intermittent[idx] = float(10 + (idx % 5) * 3)

    return {
        "SKU-SEASONAL": seasonal,
        "SKU-TREND": trend,
        "SKU-INTERMITTENT": intermittent,
    }


def test_fast_benchmark_all_baselines_execute_without_error() -> None:
    """Ensure all baseline models run in backtest without throwing or producing NaNs."""
    suite = _generate_synthetic_benchmark_suite()

    providers = [
        SeasonalNaiveProvider(seasonal_periods=4),
        MovingAverageProvider(window=4),
        CrostonSBAProvider(),
        AdaptiveMeanReversionProvider(),
        RidgeARXProvider(),
        ETSProvider(),
    ]

    for sku_name, series_values in suite.items():
        report = compare_providers(
            series_values,
            providers,
            horizon=2,
            min_train_size=12,
            step=2,
            series_id=sku_name,
        )

        assert report.series_id == sku_name
        assert report.selected_provider in [p.name for p in providers]
        assert len(report.evaluations) == len(providers)

        for eval_item in report.evaluations:
            assert eval_item.status == "completed", f"{eval_item.provider} failed on {sku_name}: {eval_item.error}"
            assert eval_item.backtest is not None
            metrics = eval_item.backtest.aggregate_metrics

            # Check core metrics are finite numbers
            assert "wape" in metrics
            assert "mase" in metrics
            assert "bias" in metrics
            assert math.isfinite(metrics["wape"])
            assert math.isfinite(metrics["bias"])
            assert metrics["wape"] >= 0.0


def test_benchmark_specialized_model_strengths() -> None:
    """Verify that specialized models outperform naive baselines on their target pattern."""
    suite = _generate_synthetic_benchmark_suite()

    # 1. On Intermittent demand: Croston SBA should handle zero-inflation without division by zero
    report_intermittent = compare_providers(
        suite["SKU-INTERMITTENT"],
        [
            CrostonSBAProvider(),
            MovingAverageProvider(window=4),
        ],
        horizon=2,
        min_train_size=12,
        step=2,
    )
    croston_eval = next(e for e in report_intermittent.evaluations if e.provider == "croston_sba")
    assert croston_eval.status == "completed"
    assert croston_eval.backtest is not None
    assert math.isfinite(croston_eval.backtest.aggregate_metrics["wape"])

    # 2. On Seasonal demand: SeasonalNaive with correct period should achieve low WAPE
    report_seasonal = compare_providers(
        suite["SKU-SEASONAL"],
        [
            SeasonalNaiveProvider(seasonal_periods=4),
            MovingAverageProvider(window=2),
        ],
        horizon=2,
        min_train_size=12,
        step=2,
    )
    snaive_eval = next(e for e in report_seasonal.evaluations if e.provider == "seasonal_naive")
    ma_eval = next(e for e in report_seasonal.evaluations if e.provider == "moving_average")
    assert snaive_eval.backtest is not None and ma_eval.backtest is not None
    # Seasonal Naive should beat naive Moving Average on perfectly periodic data
    assert snaive_eval.backtest.aggregate_metrics["wape"] < ma_eval.backtest.aggregate_metrics["wape"]
    assert report_seasonal.selected_provider == "seasonal_naive"
