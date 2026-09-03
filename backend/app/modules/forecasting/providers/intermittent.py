"""Intermittent-demand providers."""

from __future__ import annotations

import dataclasses

import numpy as np

from ..schemas import ForecastRequest, ForecastResult
from .base import ForecastProvider
from .statistical import _clean_history, _result_from_base


@dataclasses.dataclass(frozen=True)
class CrostonSBAProvider(ForecastProvider):
    """Croston's Syntetos-Boylan approximation for sparse demand.

    The provider estimates non-zero demand size and the interval between
    non-zero events independently.  It emits a flat future rate, which is the
    appropriate baseline for replenishment decisions before adding seasonality
    or known future events.
    """

    alpha: float = 0.1

    name = "croston_sba"
    version = "1.0.0"

    def __post_init__(self) -> None:
        if not np.isfinite(self.alpha) or not 0.0 < self.alpha <= 1.0:
            raise ValueError("alpha must be finite and in the interval (0, 1]")

    def forecast(self, request: ForecastRequest) -> ForecastResult:
        raw_history = _clean_history(request.target)
        history = np.maximum(raw_history, 0.0)
        negative_clamped = int(np.count_nonzero(raw_history < 0.0))
        positive_indexes = np.flatnonzero(history > 0.0)

        if positive_indexes.size == 0:
            return _result_from_base(
                request=request,
                provider=self,
                base_forecast=np.zeros(request.horizon, dtype=np.float64),
                residuals=history,
                history=history,
                metadata={
                    "history_length": int(history.size),
                    "alpha": self.alpha,
                    "fit_status": "no_positive_demand",
                    "positive_periods": 0,
                    "negative_values_clamped": negative_clamped,
                },
            )

        first_index = int(positive_indexes[0])
        demand_size = float(history[first_index])
        interval = float(first_index + 1)
        last_positive_index = first_index
        fitted = np.zeros(history.size, dtype=np.float64)

        # The forecast for period t uses the state available before observing
        # t.  This makes residual intervals honest and keeps backtests causal.
        for index in range(first_index + 1, history.size):
            fitted[index] = (1.0 - self.alpha / 2.0) * demand_size / interval
            observed = float(history[index])
            if observed > 0.0:
                gap = float(index - last_positive_index)
                demand_size += self.alpha * (observed - demand_size)
                interval += self.alpha * (gap - interval)
                last_positive_index = index

        level = (1.0 - self.alpha / 2.0) * demand_size / max(interval, 1e-12)
        base = np.full(request.horizon, max(level, 0.0), dtype=np.float64)
        residuals = history[first_index + 1 :] - fitted[first_index + 1 :]
        return _result_from_base(
            request=request,
            provider=self,
            base_forecast=base,
            residuals=residuals,
            history=history,
            metadata={
                "history_length": int(history.size),
                "alpha": self.alpha,
                "fit_status": "fitted",
                "positive_periods": int(positive_indexes.size),
                "negative_values_clamped": negative_clamped,
                "last_positive_period": last_positive_index,
                "estimated_demand_size": demand_size,
                "estimated_interval": interval,
            },
        )


__all__ = ["CrostonSBAProvider"]
