"""TimesFM foundation model provider adapter for Pareto.

Supports:
  - 'timesfm_2_5': Apache-2.0 licensed checkpoint adapter for production evaluation.
  - 'timesfm_3_research': Non-commercial research benchmark adapter.

Gracefully handles environments where torch/timesfm are not installed by
reporting capability status and diagnostic setup instructions.
"""

from __future__ import annotations

from typing import Any, ClassVar

import numpy as np

from ..schemas import ForecastRequest, ForecastResult
from .base import ForecastProvider, ForecastProviderUnavailable

# Check dynamic availability of timesfm runtime
_HAS_TIMESFM = False
try:
    import timesfm  # noqa: F401
    import torch  # noqa: F401

    _HAS_TIMESFM = True
except ImportError:
    _HAS_TIMESFM = False


class TimesFMProvider(ForecastProvider):
    """Adapter for Google Research TimesFM time-series foundation model."""

    version: ClassVar[str] = "3.0.1"

    def __init__(
        self,
        *,
        variant: str = "timesfm_2_5",
        checkpoint_repo: str | None = None,
        model_instance: Any = None,
    ) -> None:
        if variant not in {"timesfm_2_5", "timesfm_3_research"}:
            raise ValueError(f"unsupported TimesFM variant: {variant}")
        self._variant = variant
        self._model = model_instance
        self._checkpoint_repo = checkpoint_repo or (
            "google/timesfm-2.5-200m-pytorch"
            if variant == "timesfm_2_5"
            else "google/timesfm-3.0-pytorch"
        )

    @property
    def name(self) -> str:
        return self._variant

    @classmethod
    def is_runtime_available(cls) -> bool:
        """Check if torch and timesfm are installed in the active environment."""
        return _HAS_TIMESFM

    def describe(self) -> dict[str, str]:
        """Expose readiness separately from package installation."""

        return {
            "provider": self.name,
            "version": self.version,
            "status": (
                "unavailable"
                if self._model is None
                else "experimental"
                if self.name == "timesfm_3_research"
                else "ready"
            ),
        }

    def forecast(self, request: ForecastRequest) -> ForecastResult:
        history = np.asarray(request.target, dtype=np.float64)
        if history.size == 0:
            raise ValueError("history cannot be empty")

        if self._model is None:
            raise ForecastProviderUnavailable(
                f"TimesFM provider {self.name} is unavailable: load the "
                f"{self._checkpoint_repo} checkpoint before requesting a forecast."
            )
        # TimesFM 3 exposes predict(context=..., horizon=...) and returns a
        # ForecastOutput object.  Keep a narrow legacy branch for a 2.5
        # adapter, but never silently substitute a statistical forecast.
        if hasattr(self._model, "predict"):
            output = self._model.predict(
                context=history,
                horizon=request.horizon,
                ts_id=request.series_id,
                return_quantiles=True,
                make_positive=True,
            )
            point_raw = getattr(output, "forecast", None)
            quantiles_raw = getattr(output, "quantiles", None)
        elif hasattr(self._model, "forecast"):
            point_raw, quantiles_raw = self._model.forecast(
                horizon=request.horizon,
                inputs=[history],
            )
            point_raw = point_raw[0]
            quantiles_raw = quantiles_raw[0] if quantiles_raw is not None else None
        else:
            raise ForecastProviderUnavailable(
                f"Unsupported TimesFM adapter interface for provider {self.name}."
            )

        if point_raw is None:
            raise ForecastProviderUnavailable(
                f"TimesFM returned no point forecast for {self.name}."
            )
        point_arr = np.asarray(point_raw, dtype=np.float64).reshape(-1)
        if point_arr.size != request.horizon:
            raise ForecastProviderUnavailable(
                f"TimesFM returned {point_arr.size} points; expected {request.horizon}."
            )
        point_arr = np.maximum(point_arr, 0.0)

        quantile_levels = (0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9)
        if quantiles_raw is not None:
            q_matrix = np.asarray(quantiles_raw, dtype=np.float64)
            if q_matrix.ndim != 2 or q_matrix.shape != (
                request.horizon,
                len(quantile_levels),
            ):
                raise ForecastProviderUnavailable(
                    "TimesFM quantiles have an unexpected shape; refusing to "
                    "publish an unverified distribution."
                )
        else:
            raise ForecastProviderUnavailable(
                "TimesFM checkpoint raw quantiles not available; refusing to "
                "manufacture synthetic distribution."
            )

        residuals = history - float(np.mean(history))
        return ForecastResult(
            provider=self.name,
            model_version=self.version,
            series_id=request.series_id,
            horizon=request.horizon,
            point_forecast=point_arr,
            quantile_levels=quantile_levels,
            quantile_forecast=q_matrix,
            metadata={
                "model": self.name,
                "checkpoint": self._checkpoint_repo,
                "commercial_use_restricted": self.name == "timesfm_3_research",
                "runtime_status": "active_foundation_model",
            },
        )


__all__ = ["TimesFMProvider"]
