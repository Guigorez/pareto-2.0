"""Tests for evidence-based comparison of forecast providers."""

from __future__ import annotations

import numpy as np
import pytest

from app.modules.forecasting import (
    ForecastProvider,
    ForecastRequest,
    ForecastResult,
    compare_providers,
)
from app.modules.forecasting.providers import (
    MovingAverageProvider,
    SeasonalNaiveProvider,
)


class BrokenProvider(ForecastProvider):
    name = "broken"
    version = "0.0.1"

    def forecast(self, request: ForecastRequest) -> ForecastResult:
        raise RuntimeError("research checkpoint unavailable")


def test_compare_providers_uses_identical_folds_and_selects_best_baseline() -> None:
    values = np.asarray([10, 20] * 12, dtype=float)
    report = compare_providers(
        values,
        [
            SeasonalNaiveProvider(seasonal_periods=2),
            MovingAverageProvider(window=4),
        ],
        horizon=2,
        min_train_size=6,
        step=2,
        series_id="SKU-1",
    )

    assert report.selected_provider == "seasonal_naive"
    assert [item.rank for item in report.evaluations] == [1, 2]
    assert all(item.backtest is not None for item in report.evaluations)
    assert report.to_dict()["evaluations"][0]["backtest"]["fold_count"] == 9


def test_compare_providers_keeps_failed_candidate_visible() -> None:
    report = compare_providers(
        [4, 5, 4, 5, 4, 5, 4, 5],
        [BrokenProvider(), SeasonalNaiveProvider(seasonal_periods=2)],
        horizon=2,
        min_train_size=4,
    )

    failed = next(item for item in report.evaluations if item.provider == "broken")
    healthy = next(
        item for item in report.evaluations if item.provider == "seasonal_naive"
    )
    assert failed.status == "failed"
    assert failed.rank is None
    assert "research checkpoint unavailable" in (failed.error or "")
    assert report.selected_provider == healthy.provider


def test_compare_providers_rejects_duplicate_candidates_and_invalid_weights() -> None:
    provider = SeasonalNaiveProvider(seasonal_periods=2)
    with pytest.raises(ValueError, match="duplicate"):
        compare_providers([1, 2, 1, 2, 1, 2], [provider, provider], horizon=1)

    with pytest.raises(ValueError, match="positive"):
        compare_providers(
            [1, 2, 1, 2, 1, 2],
            [provider],
            horizon=1,
            score_weights={"wape": 0.0},
        )
