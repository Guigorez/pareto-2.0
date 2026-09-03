"""Rolling-origin backtesting for forecast providers."""

from __future__ import annotations

import dataclasses
from collections.abc import Mapping, Sequence
from typing import Any

import numpy as np

from .metrics import evaluate_forecast
from .providers.base import ForecastProvider
from .schemas import DEFAULT_QUANTILES, ForecastRequest, ForecastResult


@dataclasses.dataclass(frozen=True)
class BacktestFold:
    """One historical forecast origin and its realized outcome."""

    origin: int
    actual: np.ndarray
    result: ForecastResult
    metrics: Mapping[str, float | None]

    def __post_init__(self) -> None:
        actual = np.asarray(self.actual, dtype=np.float64)
        if actual.ndim != 1 or actual.size != self.result.horizon:
            raise ValueError("fold actual values must match result horizon")
        object.__setattr__(self, "actual", actual.copy())
        object.__setattr__(self, "metrics", dict(self.metrics))

    def to_dict(self) -> dict[str, Any]:
        return {
            "origin": self.origin,
            "actual": self.actual.tolist(),
            "forecast": self.result.to_dict(),
            "metrics": dict(self.metrics),
        }


@dataclasses.dataclass(frozen=True)
class BacktestReport:
    """Complete rolling-origin report for one provider and one series."""

    provider: str
    horizon: int
    folds: tuple[BacktestFold, ...]
    aggregate_metrics: Mapping[str, float | None]

    def __post_init__(self) -> None:
        if not self.folds:
            raise ValueError("BacktestReport requires at least one fold")
        object.__setattr__(self, "folds", tuple(self.folds))
        object.__setattr__(self, "aggregate_metrics", dict(self.aggregate_metrics))

    def to_dict(self) -> dict[str, Any]:
        return {
            "provider": self.provider,
            "horizon": self.horizon,
            "fold_count": len(self.folds),
            "aggregate_metrics": dict(self.aggregate_metrics),
            "folds": [fold.to_dict() for fold in self.folds],
        }


def _aggregate_metrics(
    folds: Sequence[BacktestFold],
) -> dict[str, float | None]:
    names = sorted({name for fold in folds for name in fold.metrics})
    aggregate: dict[str, float | None] = {}
    for name in names:
        values = [
            float(fold.metrics[name])
            for fold in folds
            if fold.metrics.get(name) is not None
        ]
        aggregate[name] = float(np.mean(values)) if values else None
    return aggregate


def rolling_backtest(
    values: Sequence[float] | np.ndarray,
    provider: ForecastProvider,
    horizon: int,
    min_train_size: int | None = None,
    step: int = 1,
    quantiles: tuple[float, ...] = DEFAULT_QUANTILES,
    series_id: str | None = None,
    frequency: str = "W",
) -> BacktestReport:
    """Evaluate a provider using expanding-window rolling origins.

    At each origin, only ``values[:origin]`` is passed to the provider. This
    is the central anti-leakage guarantee of the first backtesting layer.
    """

    history = np.asarray(values, dtype=np.float64)
    if history.ndim != 1:
        raise ValueError("values must be one-dimensional")
    if history.size == 0 or np.isinf(history).any():
        raise ValueError("values must be non-empty and contain no infinite values")
    if not isinstance(horizon, int) or isinstance(horizon, bool) or horizon <= 0:
        raise ValueError("horizon must be a positive integer")
    if not isinstance(step, int) or isinstance(step, bool) or step <= 0:
        raise ValueError("step must be a positive integer")

    if min_train_size is None:
        min_train_size = max(horizon * 2, 8)
    if min_train_size <= 0:
        raise ValueError("min_train_size must be greater than zero")
    if history.size < min_train_size + horizon:
        raise ValueError(
            "not enough observations for one backtest fold: need at least "
            f"{min_train_size + horizon}, received {history.size}"
        )

    raw_period = getattr(provider, "seasonal_periods", 1)
    seasonal_period = int(raw_period) if raw_period is not None else 1
    folds: list[BacktestFold] = []
    last_origin = history.size - horizon
    for origin in range(min_train_size, last_origin + 1, step):
        request = ForecastRequest(
            target=history[:origin],
            horizon=horizon,
            quantiles=quantiles,
            series_id=series_id,
            frequency=frequency,
        )
        result = provider.forecast(request)
        actual = history[origin : origin + horizon]
        metrics = evaluate_forecast(
            actual,
            result,
            insample=history[:origin],
            seasonal_period=seasonal_period,
        )
        folds.append(
            BacktestFold(
                origin=origin,
                actual=actual,
                result=result,
                metrics=metrics,
            )
        )

    if not folds:
        raise ValueError("backtest configuration produced no folds")

    return BacktestReport(
        provider=provider.name,
        horizon=horizon,
        folds=tuple(folds),
        aggregate_metrics=_aggregate_metrics(folds),
    )
