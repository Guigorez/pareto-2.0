"""Adaptive Mean-Reversion and Promo Shock Decay Forecast Provider.

Retail sales frequently experience temporary promotional or seasonal spikes that
mean-revert back to long-term median demand. This provider combines robust median
anchors with exponential shock decay and Croston intermittent demand routing.
"""

from __future__ import annotations

from typing import ClassVar

import numpy as np

from ..schemas import ForecastRequest, ForecastResult
from .base import ForecastProvider
from .intermittent import CrostonSBAProvider
from .statistical import _clean_history, _result_from_base


def _apply_planned_promotions(
    point_forecast: np.ndarray,
    request: ForecastRequest,
) -> tuple[np.ndarray, list[dict[str, object]]]:
    """Apply only explicitly supplied scenario lifts, preserving provenance."""

    adjusted = np.asarray(point_forecast, dtype=np.float64).copy()
    applied: list[dict[str, object]] = []
    for promo in request.planned_promotions:
        p_start = promo.period_start
        p_end = min(p_start + promo.duration_periods, request.horizon)
        if 0 <= p_start < request.horizon:
            adjusted[p_start:p_end] *= promo.expected_lift
            applied.append(
                {
                    "name": promo.name,
                    "period_start": p_start,
                    "duration_periods": promo.duration_periods,
                    "expected_lift": promo.expected_lift,
                    "discount_percentage": promo.discount_percentage,
                    "effect_source": "user_supplied_scenario_assumption",
                }
            )
    return adjusted, applied


class AdaptiveMeanReversionProvider(ForecastProvider):
    """Adaptive model with median anchor, exponential shock decay and intermittent fallback.

    Uses a transparent post-promotional mean-reversion hypothesis. It must be
    benchmarked against baselines for each tenant and segment before selection.
    """

    name: ClassVar[str] = "adaptive_mean_reversion"
    version: ClassVar[str] = "1.0.0"

    def __init__(
        self,
        anchor_window: int = 12,
        decay_rate: float = 0.5,
        intermittency_threshold: float = 0.35,
    ) -> None:
        if anchor_window < 2:
            raise ValueError("anchor_window must be at least 2")
        if not 0.0 < decay_rate < 1.0:
            raise ValueError("decay_rate must be strictly between 0 and 1")
        if not 0.0 <= intermittency_threshold <= 1.0:
            raise ValueError("intermittency_threshold must be between 0 and 1")

        self.anchor_window = anchor_window
        self.decay_rate = decay_rate
        self.intermittency_threshold = intermittency_threshold
        self._croston = CrostonSBAProvider()

    def forecast(self, request: ForecastRequest) -> ForecastResult:
        history = _clean_history(request.target)
        if history.size == 0:
            raise ValueError("history cannot be empty")

        zero_fraction = float(np.mean(history == 0.0))

        # Regime 1: Intermittent or sparse demand -> Route to Croston SBA
        if zero_fraction >= self.intermittency_threshold:
            croston_res = self._croston.forecast(request)
            point_forecast, applied_promotions = _apply_planned_promotions(
                croston_res.point_forecast, request
            )
            quantile_forecast = np.asarray(croston_res.quantile_forecast).copy()
            if applied_promotions:
                for promotion in applied_promotions:
                    start = int(promotion["period_start"])
                    end = min(
                        start + int(promotion["duration_periods"]),
                        request.horizon,
                    )
                    quantile_forecast[start:end] *= float(
                        promotion["expected_lift"]
                    )
            return ForecastResult(
                provider=self.name,
                model_version=self.version,
                series_id=request.series_id,
                horizon=request.horizon,
                point_forecast=point_forecast,
                quantile_levels=request.quantiles,
                quantile_forecast=quantile_forecast,
                metadata={
                    "regime": "intermittent_croston_sba",
                    "zero_fraction": zero_fraction,
                    "promotion_assumption_mode": (
                        "user_supplied_expected_lift"
                        if applied_promotions
                        else "none"
                    ),
                    "planned_promotions": applied_promotions,
                    **croston_res.metadata,
                },
            )

        # Regime 2: Continuous retail demand -> Median anchor + exponential shock decay
        eff_window = min(history.size, self.anchor_window)
        recent_slice = history[-eff_window:]
        anchor = float(np.median(recent_slice))
        last_observation = float(history[-1])
        shock = last_observation - anchor

        # Decay shock exponentially across horizon: decay_rate^h
        steps = np.arange(1, request.horizon + 1, dtype=np.float64)
        decay_factors = self.decay_rate**steps
        point_forecast = anchor + decay_factors * shock

        # Incorporate future retail calendar spikes if provided
        if request.future_covariates and "retail_event_intensity" in request.future_covariates:
            event_intensities = np.asarray(
                request.future_covariates["retail_event_intensity"],
                dtype=np.float64,
            )
            if event_intensities.size == (history.size + request.horizon):
                future_events = event_intensities[history.size : history.size + request.horizon]
                # Modulate peak demand proportional to baseline anchor
                point_forecast += anchor * future_events

        applied_promotions: list[dict[str, object]] = []
        if request.planned_promotions:
            point_forecast, applied_promotions = _apply_planned_promotions(
                point_forecast, request
            )

        point_forecast = np.maximum(point_forecast, 0.0)

        # Calculate in-sample residuals for non-parametric conformal quantile intervals
        in_sample_anchor = float(np.median(history))
        residuals = history - in_sample_anchor

        return _result_from_base(
            request,
            self,
            point_forecast,
            residuals,
            history,
            metadata={
                "regime": "mean_reversion_decay",
                "anchor": anchor,
                "shock": shock,
                "decay_rate": self.decay_rate,
                "anchor_window": eff_window,
                "zero_fraction": zero_fraction,
                "promotion_assumption_mode": (
                    "user_supplied_expected_lift"
                    if applied_promotions
                    else "none"
                ),
                "planned_promotions": applied_promotions,
            },
        )


__all__ = ["AdaptiveMeanReversionProvider"]
