"""Small, deterministic baseline providers.

These models are deliberately dependency-light. They establish the baseline
that any future ETS, TimesFM or Pareto-specific model must beat in backtesting.
"""

from __future__ import annotations

import dataclasses
from typing import Sequence

import numpy as np

from ..schemas import ForecastRequest, ForecastResult
from .base import ForecastProvider

_NORMAL_Z = {
    0.1: -1.2815515655446004,
    0.2: -0.8416212335729143,
    0.3: -0.5244005127080409,
    0.4: -0.2533471031357997,
    0.5: 0.0,
    0.6: 0.2533471031357997,
    0.7: 0.5244005127080409,
    0.8: 0.8416212335729143,
    0.9: 1.2815515655446004,
}


def _clean_history(values: Sequence[float] | np.ndarray) -> np.ndarray:
    """Interpolate missing observations using the nearest known history."""

    history = np.asarray(values, dtype=np.float64)
    valid = np.flatnonzero(np.isfinite(history))
    if valid.size == 0:
        raise ValueError("target must contain at least one finite observation")
    positions = np.arange(history.size)
    return np.interp(positions, valid, history[valid])


def _fallback_scale(history: np.ndarray) -> float:
    """Estimate a non-negative scale for short or constant histories."""

    if history.size <= 1:
        return max(abs(float(history[0])) * 0.2, 0.0)
    scale = float(np.std(history))
    if scale > 1e-9:
        return scale
    return max(float(np.mean(np.abs(history))) * 0.1, 0.0)


def _residual_offsets(
    residuals: np.ndarray,
    levels: tuple[float, ...],
    history: np.ndarray,
) -> np.ndarray:
    """Build ordered residual offsets for requested quantile levels."""

    finite_residuals = residuals[np.isfinite(residuals)]
    if finite_residuals.size >= 2:
        offsets = np.quantile(finite_residuals, levels)
    else:
        scale = _fallback_scale(history)
        offsets = np.asarray(
            [_NORMAL_Z.get(level, 0.0) * scale for level in levels],
            dtype=np.float64,
        )
    return np.maximum.accumulate(np.asarray(offsets, dtype=np.float64))


def _result_from_base(
    request: ForecastRequest,
    provider: ForecastProvider,
    base_forecast: np.ndarray,
    residuals: np.ndarray,
    history: np.ndarray,
    metadata: dict[str, object],
) -> ForecastResult:
    """Construct a non-negative point and quantile result."""

    offsets = _residual_offsets(residuals, request.quantiles, history)
    quantile_forecast = np.maximum(
        base_forecast[:, None] + offsets[None, :],
        0.0,
    )
    point_forecast = np.maximum(base_forecast, 0.0)
    return ForecastResult(
        provider=provider.name,
        model_version=provider.version,
        series_id=request.series_id,
        horizon=request.horizon,
        point_forecast=point_forecast,
        quantile_levels=request.quantiles,
        quantile_forecast=quantile_forecast,
        metadata=metadata,
    )


@dataclasses.dataclass(frozen=True)
class SeasonalNaiveProvider(ForecastProvider):
    """Repeat the most recent seasonal cycle.

    When ``seasonal_periods`` is omitted (or ``None``), the provider infers
    the cycle from the series frequency (D=7, W=52/13/4, M=12) or from
    ``request.seasonal_period``. An explicit integer overrides automatic inference.
    """

    seasonal_periods: int | None = None

    name = "seasonal_naive"
    version = "1.0.0"

    def __post_init__(self) -> None:
        if self.seasonal_periods is not None:
            if not isinstance(self.seasonal_periods, int) or isinstance(
                self.seasonal_periods, bool
            ):
                raise ValueError("seasonal_periods must be an integer")
            if self.seasonal_periods <= 0:
                raise ValueError("seasonal_periods must be greater than zero")

    def forecast(self, request: ForecastRequest) -> ForecastResult:
        history = _clean_history(request.target)
        if request.seasonal_period is not None:
            target_period = request.seasonal_period
        elif self.seasonal_periods is not None:
            target_period = self.seasonal_periods
        else:
            freq = (request.frequency or "W").upper()
            if freq == "D":
                target_period = 7
            elif freq == "W":
                if history.size >= 104:
                    target_period = 52
                elif history.size >= 26:
                    target_period = 13
                elif history.size >= 8:
                    target_period = 4
                else:
                    target_period = max(1, min(4, history.size))
            elif freq == "M":
                target_period = (
                    12 if history.size >= 24 else max(1, min(3, history.size))
                )
            else:
                target_period = 7

        period = max(1, min(target_period, history.size))
        pattern = history[-period:]
        base = np.resize(pattern, request.horizon).astype(np.float64)
        residuals = (
            history[period:] - history[:-period]
            if history.size > period
            else np.asarray([], dtype=np.float64)
        )
        return _result_from_base(
            request=request,
            provider=self,
            base_forecast=base,
            residuals=residuals,
            history=history,
            metadata={
                "history_length": int(history.size),
                "seasonal_periods": target_period,
                "effective_period": int(period),
            },
        )


@dataclasses.dataclass(frozen=True)
class MovingAverageProvider(ForecastProvider):
    """Repeat the mean of the latest observations."""

    window: int = 4

    name = "moving_average"
    version = "1.0.0"

    def __post_init__(self) -> None:
        if not isinstance(self.window, int) or isinstance(self.window, bool):
            raise ValueError("window must be an integer")
        if self.window <= 0:
            raise ValueError("window must be greater than zero")

    def forecast(self, request: ForecastRequest) -> ForecastResult:
        history = _clean_history(request.target)
        effective_window = min(self.window, history.size)
        base_value = float(np.mean(history[-effective_window:]))
        base = np.full(request.horizon, base_value, dtype=np.float64)

        if history.size > 1:
            one_step_predictions = np.asarray(
                [
                    np.mean(history[max(0, index - self.window) : index])
                    for index in range(1, history.size)
                ],
                dtype=np.float64,
            )
            residuals = history[1:] - one_step_predictions
        else:
            residuals = np.asarray([], dtype=np.float64)

        return _result_from_base(
            request=request,
            provider=self,
            base_forecast=base,
            residuals=residuals,
            history=history,
            metadata={
                "history_length": int(history.size),
                "window": self.window,
                "effective_window": int(effective_window),
            },
        )
