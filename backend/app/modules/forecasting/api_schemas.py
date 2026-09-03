"""HTTP contracts for the consultative forecasting endpoint.

The domain contracts in :mod:`app.modules.forecasting.schemas` deliberately do
not depend on Pydantic or FastAPI.  These models are the thin API boundary that
validates user input and keeps the transport representation separate from the
forecasting engine itself.
"""

from __future__ import annotations

from datetime import date
import math
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .schemas import DEFAULT_QUANTILES


class ForecastRunRequest(BaseModel):
    """Input for one tenant-scoped, read-only forecast run."""

    model_config = ConfigDict(extra="forbid")

    sku: str = Field(min_length=1, description="SKU or material code to forecast")
    start_date: date
    end_date: date
    horizon: int = Field(gt=0, le=104, description="Number of future periods")
    provider: str = Field(default="seasonal_naive", min_length=1)
    frequency: str = Field(default="W", min_length=1)
    channel: str | None = None
    quantiles: tuple[float, ...] = DEFAULT_QUANTILES
    include_empty: bool = True
    include_terminal_statuses: bool = False
    run_backtest: bool = True
    min_train_size: int | None = Field(default=None, gt=0)
    step: int = Field(default=1, gt=0)

    @field_validator("sku", "provider", "frequency")
    @classmethod
    def _strip_non_empty_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("value cannot be empty")
        return normalized

    @field_validator("channel")
    @classmethod
    def _strip_channel(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("quantiles")
    @classmethod
    def _validate_quantiles(cls, levels: tuple[float, ...]) -> tuple[float, ...]:
        if not levels:
            raise ValueError("quantiles must contain at least one level")
        if any(not math.isfinite(level) for level in levels):
            raise ValueError("quantiles must be finite")
        if any(level <= 0.0 or level >= 1.0 for level in levels):
            raise ValueError("quantiles must be strictly between 0 and 1")
        if any(left >= right for left, right in zip(levels, levels[1:])):
            raise ValueError("quantiles must be strictly increasing")
        return levels

    @model_validator(mode="after")
    def _validate_date_range(self) -> "ForecastRunRequest":
        if self.start_date > self.end_date:
            raise ValueError("start_date cannot be after end_date")
        return self


class ForecastComparisonRequest(BaseModel):
    """Input for comparing several providers on the same historical window."""

    model_config = ConfigDict(extra="forbid")

    sku: str = Field(min_length=1, description="SKU or material code to compare")
    start_date: date
    end_date: date
    horizon: int = Field(gt=0, le=104, description="Number of future periods")
    providers: tuple[str, ...] = (
        "seasonal_naive",
        "moving_average",
        "ets",
        "croston_sba",
    )
    frequency: str = Field(default="W", min_length=1)
    channel: str | None = None
    quantiles: tuple[float, ...] = DEFAULT_QUANTILES
    include_empty: bool = True
    include_terminal_statuses: bool = False
    min_train_size: int | None = Field(default=None, gt=0)
    step: int = Field(default=1, gt=0)
    target_coverage: float = Field(default=0.8, gt=0.0, lt=1.0)

    @field_validator("sku", "frequency")
    @classmethod
    def _strip_non_empty_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("value cannot be empty")
        return normalized

    @field_validator("providers")
    @classmethod
    def _normalize_providers(cls, values: tuple[str, ...]) -> tuple[str, ...]:
        if not values:
            raise ValueError("providers must contain at least one provider")
        normalized = tuple(value.strip() for value in values)
        if any(not value for value in normalized):
            raise ValueError("provider names cannot be empty")
        if len(normalized) != len(set(normalized)):
            raise ValueError("providers cannot contain duplicates")
        if len(normalized) > 8:
            raise ValueError("providers cannot contain more than 8 candidates")
        return normalized

    @field_validator("channel")
    @classmethod
    def _strip_channel(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("quantiles")
    @classmethod
    def _validate_quantiles(cls, levels: tuple[float, ...]) -> tuple[float, ...]:
        if not levels:
            raise ValueError("quantiles must contain at least one level")
        if any(not math.isfinite(level) for level in levels):
            raise ValueError("quantiles must be finite")
        if any(level <= 0.0 or level >= 1.0 for level in levels):
            raise ValueError("quantiles must be strictly between 0 and 1")
        if any(left >= right for left, right in zip(levels, levels[1:])):
            raise ValueError("quantiles must be strictly increasing")
        return levels

    @model_validator(mode="after")
    def _validate_date_range(self) -> "ForecastComparisonRequest":
        if self.start_date > self.end_date:
            raise ValueError("start_date cannot be after end_date")
        return self


class ForecastRunResponse(BaseModel):
    """JSON response shared by the UI, agents and future integrations."""

    model_config = ConfigDict(extra="forbid")

    series: dict[str, Any]
    forecast: dict[str, Any]
    backtest: dict[str, Any] | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class ForecastRecommendationRequest(ForecastRunRequest):
    """Forecast request with read-only replenishment policy inputs."""

    current_stock: float = Field(ge=0.0)
    lead_time_periods: int = Field(ge=0)
    review_periods: int = Field(default=1, gt=0)
    service_level: float = Field(default=0.9, gt=0.0, lt=1.0)
    min_order_quantity: float = Field(default=0.0, ge=0.0)
    order_multiple: float = Field(default=1.0, gt=0.0)
    inbound_by_period: tuple[float, ...] = ()

    @field_validator("inbound_by_period")
    @classmethod
    def _validate_inbound(cls, values: tuple[float, ...]) -> tuple[float, ...]:
        if any(not math.isfinite(value) or value < 0.0 for value in values):
            raise ValueError("inbound_by_period values must be finite and non-negative")
        return values


class ForecastProviderResponse(BaseModel):
    """Public provider capability advertised to the UI and agents."""

    model_config = ConfigDict(extra="forbid")

    provider: str
    version: str


class ForecastComparisonResponse(BaseModel):
    """JSON response containing the source series and provider ranking."""

    model_config = ConfigDict(extra="forbid")

    series: dict[str, Any]
    comparison: dict[str, Any]
    metadata: dict[str, Any] = Field(default_factory=dict)


class ForecastRecommendationResponse(BaseModel):
    """JSON response combining forecast evidence and replenishment signal."""

    model_config = ConfigDict(extra="forbid")

    series: dict[str, Any]
    forecast: dict[str, Any]
    recommendation: dict[str, Any]
    metadata: dict[str, Any] = Field(default_factory=dict)


__all__ = [
    "ForecastComparisonRequest",
    "ForecastComparisonResponse",
    "ForecastRecommendationRequest",
    "ForecastRecommendationResponse",
    "ForecastProviderResponse",
    "ForecastRunRequest",
    "ForecastRunResponse",
]
