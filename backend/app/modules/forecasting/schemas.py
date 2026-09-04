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
class PlannedPromotion:
    """Marketing or commercial promotional event scheduled during the forecast horizon."""

    name: str
    period_start: int  # 0-indexed period within the horizon
    duration_periods: int = 1
    expected_lift: float = 1.0  # multiplier, e.g. 1.5 = +50% sales
    discount_percentage: float = 0.0  # e.g. 0.15 = 15% discount

    def __post_init__(self) -> None:
        if self.period_start < 0:
            raise ValueError("period_start must be non-negative")
        if self.duration_periods <= 0:
            raise ValueError("duration_periods must be greater than zero")
        if self.expected_lift <= 0.0:
            raise ValueError("expected_lift must be greater than zero")
        if not (0.0 <= self.discount_percentage < 1.0):
            raise ValueError("discount_percentage must be between 0.0 and 1.0")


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
    seasonal_period: int | None = None
    planned_promotions: tuple[PlannedPromotion, ...] = ()
    metadata: Mapping[str, Any] = dataclasses.field(default_factory=dict)

    def __post_init__(self) -> None:
        if not isinstance(self.horizon, int) or isinstance(self.horizon, bool):
            raise ValueError("horizon must be an integer")
        if self.horizon <= 0:
            raise ValueError("horizon must be greater than zero")
        if self.seasonal_period is not None:
            if not isinstance(self.seasonal_period, int) or isinstance(
                self.seasonal_period, bool
            ):
                raise ValueError("seasonal_period must be an integer")
            if self.seasonal_period <= 0:
                raise ValueError("seasonal_period must be greater than zero")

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
        object.__setattr__(self, "seasonal_period", self.seasonal_period)
        object.__setattr__(self, "planned_promotions", tuple(self.planned_promotions or ()))
        object.__setattr__(self, "metadata", dict(self.metadata))

    @property
    def context_length(self) -> int:
        """Number of historical observations in the target."""

        return int(np.asarray(self.target).size)


@dataclasses.dataclass(frozen=True)
class ForecastResult:
    """Validated point and quantile forecast returned by a provider."""

    provider: str
    model_version: str
    series_id: str | None
    horizon: int
    point_forecast: Sequence[float] | np.ndarray
    quantile_levels: tuple[float, ...]
    quantile_forecast: Sequence[Sequence[float]] | np.ndarray
    metadata: Mapping[str, Any] = dataclasses.field(default_factory=dict)

    def __post_init__(self) -> None:
        if not isinstance(self.horizon, int) or isinstance(self.horizon, bool):
            raise ValueError("horizon must be an integer")
        if self.horizon <= 0:
            raise ValueError("horizon must be greater than zero")

        point = _as_1d_float_array(self.point_forecast, "point_forecast")
        if point.size != self.horizon:
            raise ValueError(
                f"point_forecast must match horizon ({self.horizon}); received {point.size}"
            )

        levels = _validate_quantiles(self.quantile_levels)
        quantiles = np.asarray(self.quantile_forecast, dtype=np.float64)
        if quantiles.shape != (self.horizon, len(levels)):
            raise ValueError(
                f"quantile_forecast must have shape {(self.horizon, len(levels))}; "
                f"received {quantiles.shape}"
            )
        if not np.all(np.isfinite(quantiles)):
            raise ValueError("quantile_forecast must contain only finite numbers")
        if not np.all(np.diff(quantiles, axis=1) >= -1e-9):
            raise ValueError("quantiles across levels must be monotonically non-decreasing")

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


__all__ = [
    "DEFAULT_QUANTILES",
    "ForecastRequest",
    "ForecastResult",
    "PlannedPromotion",
]
