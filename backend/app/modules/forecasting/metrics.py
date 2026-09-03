"""Forecast metrics that remain well-defined for intermittent demand."""

from __future__ import annotations

from collections.abc import Mapping, Sequence

import numpy as np

from .schemas import ForecastResult


def _aligned_finite(
    actual: Sequence[float] | np.ndarray,
    predicted: Sequence[float] | np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    actual_array = np.asarray(actual, dtype=np.float64)
    predicted_array = np.asarray(predicted, dtype=np.float64)
    if actual_array.shape != predicted_array.shape:
        raise ValueError(
            "actual and predicted must have the same shape; "
            f"received {actual_array.shape} and {predicted_array.shape}"
        )
    mask = np.isfinite(actual_array) & np.isfinite(predicted_array)
    return actual_array[mask], predicted_array[mask]


def wape(
    actual: Sequence[float] | np.ndarray,
    predicted: Sequence[float] | np.ndarray,
) -> float | None:
    """Weighted absolute percentage error, returning None for no demand."""

    actual_array, predicted_array = _aligned_finite(actual, predicted)
    denominator = float(np.sum(np.abs(actual_array)))
    if denominator <= 1e-12:
        return None
    return float(np.sum(np.abs(actual_array - predicted_array)) / denominator)


def mase(
    actual: Sequence[float] | np.ndarray,
    predicted: Sequence[float] | np.ndarray,
    insample: Sequence[float] | np.ndarray,
    seasonal_period: int = 1,
) -> float | None:
    """Mean absolute scaled error with a seasonal naive scale."""

    if seasonal_period <= 0:
        raise ValueError("seasonal_period must be greater than zero")
    actual_array, predicted_array = _aligned_finite(actual, predicted)
    history = np.asarray(insample, dtype=np.float64)
    history = history[np.isfinite(history)]
    if actual_array.size == 0 or history.size <= seasonal_period:
        return None

    scale = float(
        np.mean(np.abs(history[seasonal_period:] - history[:-seasonal_period]))
    )
    error = float(np.mean(np.abs(actual_array - predicted_array)))
    if scale <= 1e-12:
        return 0.0 if error <= 1e-12 else None
    return error / scale


def normalized_bias(
    actual: Sequence[float] | np.ndarray,
    predicted: Sequence[float] | np.ndarray,
) -> float | None:
    """Signed forecast bias normalized by total absolute demand."""

    actual_array, predicted_array = _aligned_finite(actual, predicted)
    denominator = float(np.sum(np.abs(actual_array)))
    if denominator <= 1e-12:
        return None
    return float(np.sum(predicted_array - actual_array) / denominator)


def pinball_loss(
    actual: Sequence[float] | np.ndarray,
    quantile_forecast: np.ndarray,
    quantile_levels: Sequence[float],
) -> float | None:
    """Average quantile loss across finite observations and requested levels."""

    actual_array = np.asarray(actual, dtype=np.float64)
    forecasts = np.asarray(quantile_forecast, dtype=np.float64)
    levels = np.asarray(tuple(float(level) for level in quantile_levels))
    if forecasts.ndim != 2 or forecasts.shape[0] != actual_array.size:
        raise ValueError("quantile_forecast must have shape (horizon, quantiles)")
    if forecasts.shape[1] != levels.size:
        raise ValueError("quantile_forecast columns must match quantile_levels")
    mask = np.isfinite(actual_array) & np.isfinite(forecasts).all(axis=1)
    if not mask.any():
        return None
    errors = actual_array[mask, None] - forecasts[mask]
    losses = np.maximum(levels[None, :] * errors, (levels[None, :] - 1) * errors)
    return float(np.mean(losses))


def interval_coverage(
    actual: Sequence[float] | np.ndarray,
    lower: Sequence[float] | np.ndarray,
    upper: Sequence[float] | np.ndarray,
) -> float | None:
    """Fraction of finite observations contained by an interval."""

    actual_array = np.asarray(actual, dtype=np.float64)
    lower_array = np.asarray(lower, dtype=np.float64)
    upper_array = np.asarray(upper, dtype=np.float64)
    if not (actual_array.shape == lower_array.shape == upper_array.shape):
        raise ValueError("actual, lower and upper must have the same shape")
    mask = (
        np.isfinite(actual_array) & np.isfinite(lower_array) & np.isfinite(upper_array)
    )
    if not mask.any():
        return None
    return float(
        np.mean(
            (actual_array[mask] >= lower_array[mask])
            & (actual_array[mask] <= upper_array[mask])
        )
    )


def evaluate_forecast(
    actual: Sequence[float] | np.ndarray,
    result: ForecastResult,
    insample: Sequence[float] | np.ndarray,
    seasonal_period: int = 1,
) -> dict[str, float | None]:
    """Calculate the standard metric set for one forecast fold."""

    actual_array = np.asarray(actual, dtype=np.float64)
    if actual_array.ndim != 1 or actual_array.size != result.horizon:
        raise ValueError(
            f"actual must have shape ({result.horizon},); received {actual_array.shape}"
        )

    metrics: dict[str, float | None] = {
        "wape": wape(actual_array, result.point_forecast),
        "mase": mase(
            actual_array,
            result.point_forecast,
            insample,
            seasonal_period=seasonal_period,
        ),
        "bias": normalized_bias(actual_array, result.point_forecast),
        "pinball_loss": pinball_loss(
            actual_array,
            result.quantile_forecast,
            result.quantile_levels,
        ),
    }

    levels = {level: index for index, level in enumerate(result.quantile_levels)}
    if 0.1 in levels and 0.9 in levels:
        metrics["p10_p90_coverage"] = interval_coverage(
            actual_array,
            result.quantile_forecast[:, levels[0.1]],
            result.quantile_forecast[:, levels[0.9]],
        )
    else:
        metrics["p10_p90_coverage"] = None
    return metrics
