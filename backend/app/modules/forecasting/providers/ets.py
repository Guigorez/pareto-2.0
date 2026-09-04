"""Exponential smoothing provider for regular demand series."""

from __future__ import annotations

import dataclasses

import numpy as np
from statsmodels.tsa.holtwinters import ExponentialSmoothing

from ..schemas import ForecastRequest, ForecastResult
from .base import ForecastProvider
from .statistical import _clean_history, _result_from_base


@dataclasses.dataclass(frozen=True)
class ETSProvider(ForecastProvider):
    """Holt/ETS forecast with a deterministic moving-average fallback.

    Seasonal terms are opt-in because the useful period depends on the
    calendar supplied by the caller.  A seasonal model is only fit when at
    least two complete cycles are available; otherwise the provider falls
    back to non-seasonal exponential smoothing instead of failing a batch.
    """

    trend: str | None = "add"
    seasonal: str | None = None
    seasonal_periods: int | None = None
    damped_trend: bool = True

    name = "ets"
    version = "1.0.0"

    def __post_init__(self) -> None:
        if self.trend not in {None, "add", "mul"}:
            raise ValueError("trend must be None, 'add' or 'mul'")
        if self.seasonal not in {None, "add", "mul"}:
            raise ValueError("seasonal must be None, 'add' or 'mul'")
        if self.seasonal is not None and self.seasonal_periods is None:
            raise ValueError("seasonal_periods is required when seasonal is set")
        if self.seasonal_periods is not None:
            if not isinstance(self.seasonal_periods, int) or isinstance(
                self.seasonal_periods, bool
            ):
                raise ValueError("seasonal_periods must be an integer")
            if self.seasonal_periods <= 1:
                raise ValueError("seasonal_periods must be greater than one")
        if self.damped_trend and self.trend is None:
            raise ValueError("damped_trend requires an active trend")

    @staticmethod
    def _fallback(
        request: ForecastRequest,
        provider: "ETSProvider",
        history: np.ndarray,
        reason: str,
    ) -> ForecastResult:
        """Return a stable local-level baseline if ETS cannot be fitted."""

        window = min(4, history.size)
        base_value = float(np.mean(history[-window:]))
        base = np.full(request.horizon, base_value, dtype=np.float64)
        if history.size > 1:
            one_step = np.asarray(
                [
                    np.mean(history[:index][-window:])
                    for index in range(1, history.size)
                ],
                dtype=np.float64,
            )
            residuals = history[1:] - one_step
        else:
            residuals = np.asarray([], dtype=np.float64)
        return _result_from_base(
            request=request,
            provider=provider,
            base_forecast=base,
            residuals=residuals,
            history=history,
            metadata={
                "history_length": int(history.size),
                "trend": provider.trend,
                "seasonal": provider.seasonal,
                "seasonal_periods": provider.seasonal_periods,
                "effective_seasonal_periods": None,
                "fit_status": "fallback",
                "fallback_reason": reason,
            },
        )

    def forecast(self, request: ForecastRequest) -> ForecastResult:
        history = _clean_history(request.target)
        if history.size == 0:  # Defensive: ForecastRequest already rejects this.
            raise ValueError("target must contain at least one observation")

        effective_period = self.seasonal_periods if self.seasonal is not None else None
        seasonal_disabled = False
        if effective_period is not None and history.size < 2 * effective_period:
            effective_period = None
            seasonal_disabled = True

        try:
            # Multiplicative ETS is undefined for zero/negative demand.  Let
            # statsmodels reject it and use the stable fallback below.
            model = ExponentialSmoothing(
                history,
                trend=self.trend,
                damped_trend=self.damped_trend if self.trend else False,
                seasonal=self.seasonal if effective_period is not None else None,
                seasonal_periods=effective_period,
                initialization_method="estimated",
            )
            fit = model.fit(optimized=True)
            base = np.asarray(fit.forecast(request.horizon), dtype=np.float64)
            fitted = np.asarray(getattr(fit, "fittedvalues", []), dtype=np.float64)
            residuals = (
                history - fitted if fitted.shape == history.shape else np.asarray([])
            )
            if base.shape != (request.horizon,) or not np.isfinite(base).all():
                raise ValueError("ETS returned a non-finite forecast")
        except (
            AttributeError,
            np.linalg.LinAlgError,
            RuntimeError,
            TypeError,
            ValueError,
        ) as exc:
            return self._fallback(request, self, history, type(exc).__name__)

        metadata = {
            "history_length": int(history.size),
            "trend": self.trend,
            "seasonal": self.seasonal if effective_period is not None else None,
            "seasonal_periods": self.seasonal_periods,
            "effective_seasonal_periods": effective_period,
            "fit_status": "fitted",
        }
        if seasonal_disabled:
            metadata["seasonal_disabled_reason"] = "insufficient_history_for_two_cycles"
        return _result_from_base(
            request=request,
            provider=self,
            base_forecast=base,
            residuals=residuals,
            history=history,
            metadata=metadata,
        )


__all__ = ["ETSProvider"]
