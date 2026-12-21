"""Exponential smoothing provider for regular demand series."""

from __future__ import annotations

import dataclasses
from typing import Tuple

import numpy as np

from ..schemas import ForecastRequest, ForecastResult
from .base import ForecastProvider
from .statistical import _clean_history, _result_from_base


def _fit_ets_numpy(
    history: np.ndarray,
    horizon: int,
    trend: str | None,
    damped_trend: bool,
    seasonal: str | None,
    seasonal_periods: int | None,
) -> Tuple[np.ndarray, np.ndarray]:
    """Fit Holt/Holt-Winters exponential smoothing using pure NumPy."""
    n = history.size
    if n == 1:
        fitted = history.copy()
        forecast = np.full(horizon, history[0], dtype=np.float64)
        return forecast, fitted

    if (trend == "mul" or seasonal == "mul") and np.any(history <= 0):
        raise ValueError("Multiplicative ETS requires strictly positive history")

    has_trend = trend is not None
    is_trend_mul = trend == "mul"
    m = seasonal_periods if seasonal is not None else 1
    has_seasonal = seasonal is not None and m is not None and m > 1 and n >= 2 * m
    is_season_mul = seasonal == "mul"

    l0 = float(history[0])
    if has_trend and n > 1:
        if is_trend_mul:
            b0 = max(1e-4, float(history[1] / max(1e-5, history[0])))
        else:
            b0 = float(history[1] - history[0])
    else:
        b0 = 1.0 if is_trend_mul else 0.0

    alpha_vec = np.array([0.1, 0.2, 0.3, 0.5, 0.7, 0.9], dtype=np.float64)
    beta_vec = np.array([0.01, 0.05, 0.1, 0.2] if has_trend else [0.0], dtype=np.float64)
    gamma_vec = np.array([0.05, 0.1, 0.2] if has_seasonal else [0.0], dtype=np.float64)
    phi_val = 0.98 if (has_trend and damped_trend) else 1.0

    if has_seasonal:
        s_init = np.zeros(m, dtype=np.float64)
        if seasonal == "add":
            cycle_mean = float(np.mean(history[:m]))
            for i in range(m):
                s_init[i] = history[i] - cycle_mean
        else:
            cycle_mean = max(1e-5, float(np.mean(history[:m])))
            for i in range(m):
                s_init[i] = max(1e-5, history[i] / cycle_mean)
    else:
        s_init = np.zeros(1, dtype=np.float64)

    a_grid, b_grid, g_grid = np.meshgrid(
        alpha_vec, beta_vec, gamma_vec, indexing="ij"
    )
    alpha_vec = a_grid.ravel()
    beta_vec = b_grid.ravel()
    gamma_vec = g_grid.ravel()
    n_candidates = alpha_vec.size

    level_vec = np.full(n_candidates, l0, dtype=np.float64)
    trend_state_vec = np.full(n_candidates, b0, dtype=np.float64)
    season_vec = np.tile(s_init, (n_candidates, 1))
    sse_vec = np.zeros(n_candidates, dtype=np.float64)
    fitted_all = np.empty((n, n_candidates), dtype=np.float64)
    one_minus_alpha = 1.0 - alpha_vec
    one_minus_beta = 1.0 - beta_vec
    one_minus_gamma = 1.0 - gamma_vec

    for t in range(n):
        y_t = float(history[t])

        if has_trend:
            if is_trend_mul:
                trend_effect = np.maximum(1e-5, trend_state_vec**phi_val)
                base_pred = level_vec * trend_effect
            else:
                trend_effect = phi_val * trend_state_vec
                base_pred = level_vec + trend_effect
        else:
            trend_effect = 1.0 if is_trend_mul else 0.0
            base_pred = level_vec

        if has_seasonal:
            s_idx = t % m
            s_prev = season_vec[:, s_idx]
            if is_season_mul:
                s_clamped = np.maximum(1e-5, s_prev)
                y_pred = base_pred * s_clamped
                deseasonalized = y_t / s_clamped
            else:
                y_pred = base_pred + s_prev
                deseasonalized = y_t - s_prev
        else:
            y_pred = base_pred
            deseasonalized = y_t

        err = y_t - y_pred
        sse_vec += err * err
        fitted_all[t] = y_pred

        new_l = alpha_vec * deseasonalized + one_minus_alpha * base_pred

        if has_trend:
            if is_trend_mul:
                new_b = (
                    beta_vec * (new_l / np.maximum(1e-5, level_vec))
                    + one_minus_beta * trend_effect
                )
            else:
                new_b = beta_vec * (new_l - level_vec) + one_minus_beta * trend_effect
        else:
            new_b = np.full(n_candidates, 1.0 if is_trend_mul else 0.0)

        if has_seasonal:
            if is_season_mul:
                season_vec[:, s_idx] = (
                    gamma_vec * (y_t / np.maximum(1e-5, new_l))
                    + one_minus_gamma * s_prev
                )
            else:
                season_vec[:, s_idx] = (
                    gamma_vec * (y_t - new_l) + one_minus_gamma * s_prev
                )

        level_vec = new_l
        trend_state_vec = new_b

    best_idx = int(np.argmin(sse_vec))
    l = float(level_vec[best_idx])
    trend_val = float(trend_state_vec[best_idx])
    s = season_vec[best_idx].copy()
    fitted = fitted_all[:, best_idx]

    forecast = np.zeros(horizon, dtype=np.float64)
    phi_power = 1.0
    damped_sum = 0.0
    for h in range(1, horizon + 1):
        s_idx = (n + h - 1) % m if has_seasonal else 0
        s_val = float(s[s_idx]) if has_seasonal else (1.0 if is_season_mul else 0.0)

        if has_trend:
            phi_power *= phi_val
            damped_sum += phi_power
            if is_trend_mul:
                val = l * max(1e-5, trend_val**damped_sum)
            else:
                val = l + damped_sum * trend_val
        else:
            val = l

        if has_seasonal:
            if is_season_mul:
                forecast[h - 1] = val * max(1e-5, s_val)
            else:
                forecast[h - 1] = val + s_val
        else:
            forecast[h - 1] = val

    return np.maximum(0.0, forecast), fitted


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
            base, fitted = _fit_ets_numpy(
                history=history,
                horizon=request.horizon,
                trend=self.trend,
                damped_trend=self.damped_trend if self.trend else False,
                seasonal=self.seasonal if effective_period is not None else None,
                seasonal_periods=effective_period,
            )
            residuals = (
                history - fitted if fitted.shape == history.shape else np.asarray([], dtype=np.float64)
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
