"""Domain contracts for the Pareto Forecast Engine.

The first version intentionally keeps the contracts independent from FastAPI,
SQLModel and any particular forecasting library. That makes backtesting and
provider replacement possible without changing the rest of the application.
"""

from __future__ import annotations

import dataclasses
import math
from datetime import date, datetime
from typing import Any, Mapping, Sequence

import numpy as np

DEFAULT_QUANTILES: tuple[float, ...] = (
    0.1,
    0.2,
    0.3,
    0.4,
    0.5,
    0.6,
    0.7,
    0.8,
    0.9,
)


def _as_1d_float_array(values: Sequence[float] | np.ndarray, field: str) -> np.ndarray:
    """Convert a sequence to a non-empty one-dimensional float array."""

    array = np.asarray(values, dtype=np.float64)
    if array.ndim != 1:
        raise ValueError(f"{field} must be a one-dimensional sequence")
    if array.size == 0:
        raise ValueError(f"{field} must contain at least one value")
    if np.isinf(array).any():
        raise ValueError(f"{field} cannot contain infinite values")
    if not np.isfinite(array).any():
        raise ValueError(f"{field} must contain at least one finite value")
    return array.copy()


def _validate_quantiles(levels: Sequence[float]) -> tuple[float, ...]:
    """Validate and normalize quantile levels."""

    normalized = tuple(float(level) for level in levels)
    if not normalized:
        raise ValueError("quantiles must contain at least one level")
    if any(not math.isfinite(level) for level in normalized):
        raise ValueError("quantiles must be finite")
    if any(level <= 0.0 or level >= 1.0 for level in normalized):
        raise ValueError("quantiles must be strictly between 0 and 1")
    if any(left >= right for left, right in zip(normalized, normalized[1:])):
        raise ValueError("quantiles must be strictly increasing")
    return normalized


def _validate_covariates(
    covariates: Mapping[str, Sequence[float]] | None,
    expected_length: int,
    field: str,
) -> dict[str, np.ndarray]:
    """Validate covariate vectors while preserving their names."""

    if covariates is None:
        return {}

    validated: dict[str, np.ndarray] = {}
    for name, values in covariates.items():
        if not str(name).strip():
            raise ValueError(f"{field} names cannot be empty")
        array = _as_1d_float_array(values, f"{field}[{name!r}]")
        if array.size != expected_length:
            raise ValueError(
                f"{field}[{name!r}] must contain {expected_length} values; "
                f"received {array.size}"
            )
        validated[str(name)] = array
    return validated


@dataclasses.dataclass(frozen=True)
class ForecastRequest:
    """A single-series request understood by every forecast provider.

    Missing values are allowed inside ``target`` and covariates so that a
    provider can apply a domain-appropriate imputation policy. Infinite values
    and an all-missing target are rejected at the contract boundary.
    """

    target: Sequence[float] | np.ndarray
    horizon: int
    quantiles: tuple[float, ...] = DEFAULT_QUANTILES
    series_id: str | None = None
    frequency: str = "W"
    as_of: date | datetime | None = None
    past_covariates: Mapping[str, Sequence[float]] | None = None
    future_covariates: Mapping[str, Sequence[float]] | None = None
    metadata: Mapping[str, Any] = dataclasses.field(default_factory=dict)

    def __post_init__(self) -> None:
        if not isinstance(self.horizon, int) or isinstance(self.horizon, bool):
            raise ValueError("horizon must be an integer")
        if self.horizon <= 0:
            raise ValueError("horizon must be greater than zero")

        target = _as_1d_float_array(self.target, "target")
        levels = _validate_quantiles(self.quantiles)
        past = _validate_covariates(
            self.past_covariates,
            expected_length=target.size,
            field="past_covariates",
        )
        future = _validate_covariates(
            self.future_covariates,
            expected_length=target.size + self.horizon,
            field="future_covariates",
        )

        object.__setattr__(self, "target", target)
        object.__setattr__(self, "quantiles", levels)
        object.__setattr__(self, "past_covariates", past)
        object.__setattr__(self, "future_covariates", future)
        object.__setattr__(self, "metadata", dict(self.metadata))

    @property
    def context_length(self) -> int:
        """Number of historical observations in the target."""

        return int(np.asarray(self.target).size)


@dataclasses.dataclass(frozen=True)
class ForecastResult:
    """Validated point and quantile forecast returned by a provider."""

    provider: str
    horizon: int
    point_forecast: np.ndarray
    quantile_levels: tuple[float, ...]
    quantile_forecast: np.ndarray
    series_id: str | None = None
    model_version: str = "unknown"
    metadata: Mapping[str, Any] = dataclasses.field(default_factory=dict)

    def __post_init__(self) -> None:
        if not self.provider.strip():
            raise ValueError("provider cannot be empty")
        if not isinstance(self.horizon, int) or self.horizon <= 0:
            raise ValueError("horizon must be a positive integer")

        point = np.asarray(self.point_forecast, dtype=np.float64)
        quantiles = np.asarray(self.quantile_forecast, dtype=np.float64)
        levels = _validate_quantiles(self.quantile_levels)

        if point.ndim != 1 or point.size != self.horizon:
            raise ValueError(
                f"point_forecast must have shape ({self.horizon},); "
                f"received {point.shape}"
            )
        expected_shape = (self.horizon, len(levels))
        if quantiles.shape != expected_shape:
            raise ValueError(
                f"quantile_forecast must have shape {expected_shape}; "
                f"received {quantiles.shape}"
            )
        if not np.isfinite(point).all() or not np.isfinite(quantiles).all():
            raise ValueError("forecast values must be finite")
        if len(levels) > 1 and np.any(np.diff(quantiles, axis=1) < -1e-9):
            raise ValueError("quantile forecasts must be non-decreasing")

        object.__setattr__(self, "point_forecast", point.copy())
        object.__setattr__(self, "quantile_levels", levels)
        object.__setattr__(self, "quantile_forecast", quantiles.copy())
        object.__setattr__(self, "metadata", dict(self.metadata))

    @property
    def median_index(self) -> int:
        """Index of the level closest to the median."""

        return int(np.argmin(np.abs(np.asarray(self.quantile_levels) - 0.5)))

    @property
    def median_forecast(self) -> np.ndarray:
        """Return the quantile closest to P50."""

        return self.quantile_forecast[:, self.median_index]

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-friendly representation for future API responses."""

        return {
            "provider": self.provider,
            "model_version": self.model_version,
            "series_id": self.series_id,
            "horizon": self.horizon,
            "point_forecast": self.point_forecast.tolist(),
            "quantiles": {
                str(level): self.quantile_forecast[:, index].tolist()
                for index, level in enumerate(self.quantile_levels)
            },
            "metadata": dict(self.metadata),
        }
