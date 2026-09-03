"""Evidence-based provider comparison for the forecast engine.

Provider selection is intentionally separate from inference.  A future model
may be registered and evaluated without silently becoming the production
champion; promotion remains an explicit, auditable decision.
"""

from __future__ import annotations

import dataclasses
from collections.abc import Iterable, Mapping, Sequence
from typing import Any

import numpy as np

from .backtesting import BacktestReport, rolling_backtest
from .providers.base import ForecastProvider
from .schemas import DEFAULT_QUANTILES

_DEFAULT_SCORE_WEIGHTS: Mapping[str, float] = {
    "wape": 0.40,
    "mase": 0.25,
    "pinball_loss": 0.25,
    "bias": 0.10,
    "coverage_error": 0.15,
}


def _validate_score_weights(weights: Mapping[str, float]) -> dict[str, float]:
    normalized = {str(name): float(value) for name, value in weights.items()}
    unknown = set(normalized) - set(_DEFAULT_SCORE_WEIGHTS)
    if unknown:
        raise ValueError(f"unknown score metrics: {', '.join(sorted(unknown))}")
    if any(not np.isfinite(value) or value < 0.0 for value in normalized.values()):
        raise ValueError("score weights must be finite and non-negative")
    if not any(value > 0.0 for value in normalized.values()):
        raise ValueError("score weights must contain a positive value")
    return normalized


def _metric_value(
    metrics: Mapping[str, float | None],
    metric: str,
    target_coverage: float,
) -> float | None:
    if metric == "coverage_error":
        coverage = metrics.get("p10_p90_coverage")
        return abs(float(coverage) - target_coverage) if coverage is not None else None
    value = metrics.get(metric)
    if value is None or not np.isfinite(float(value)):
        return None
    if metric == "bias":
        return abs(float(value))
    return max(float(value), 0.0)


def _rank_scores(
    metrics_by_provider: Mapping[str, Mapping[str, float | None]],
    *,
    target_coverage: float,
    weights: Mapping[str, float],
) -> dict[str, float | None]:
    """Score each provider by weighted normalized ranks across valid metrics."""

    scores = {provider: 0.0 for provider in metrics_by_provider}
    weight_totals = {provider: 0.0 for provider in metrics_by_provider}
    provider_count = len(metrics_by_provider)

    for metric, weight in weights.items():
        if weight <= 0.0:
            continue
        values = {
            provider: _metric_value(metrics, metric, target_coverage)
            for provider, metrics in metrics_by_provider.items()
        }
        valid = sorted(value for value in values.values() if value is not None)
        if not valid:
            continue

        # Equal values receive the same average rank. Missing metrics receive
        # the worst rank, making incomplete providers visible but not fatal.
        rank_by_value: dict[float, float] = {}
        for index, value in enumerate(valid):
            positions = [
                position
                for position, candidate in enumerate(valid)
                if candidate == value
            ]
            rank_by_value[value] = float(sum(positions) / len(positions))
        denominator = max(provider_count - 1, 1)
        for provider, value in values.items():
            rank = float(len(valid)) if value is None else rank_by_value[value]
            scores[provider] += weight * min(rank / denominator, 1.0)
            weight_totals[provider] += weight

    return {
        provider: (
            scores[provider] / weight_totals[provider]
            if weight_totals[provider]
            else None
        )
        for provider in metrics_by_provider
    }


@dataclasses.dataclass(frozen=True)
class ProviderEvaluation:
    """One candidate's backtest outcome, including failures."""

    provider: str
    model_version: str
    status: str
    metrics: Mapping[str, float | None]
    score: float | None
    rank: int | None
    backtest: BacktestReport | None = None
    error: str | None = None

    def __post_init__(self) -> None:
        if not self.provider.strip():
            raise ValueError("provider cannot be empty")
        if self.status not in {"completed", "failed"}:
            raise ValueError("status must be completed or failed")
        if self.status == "failed" and not self.error:
            raise ValueError("failed evaluations require an error")
        object.__setattr__(self, "metrics", dict(self.metrics))

    def to_dict(self, *, include_folds: bool = False) -> dict[str, Any]:
        backtest = None
        if self.backtest is not None:
            if include_folds:
                backtest = self.backtest.to_dict()
            else:
                backtest = {
                    "provider": self.backtest.provider,
                    "horizon": self.backtest.horizon,
                    "fold_count": len(self.backtest.folds),
                    "aggregate_metrics": dict(self.backtest.aggregate_metrics),
                }
        return {
            "provider": self.provider,
            "model_version": self.model_version,
            "status": self.status,
            "metrics": dict(self.metrics),
            "score": self.score,
            "rank": self.rank,
            "backtest": backtest,
            "error": self.error,
        }


@dataclasses.dataclass(frozen=True)
class ProviderComparisonReport:
    """Deterministic ranking of candidate providers for one series."""

    series_id: str | None
    horizon: int
    evaluations: tuple[ProviderEvaluation, ...]
    selected_provider: str | None
    target_coverage: float
    score_weights: Mapping[str, float]

    def __post_init__(self) -> None:
        if not self.evaluations:
            raise ValueError("ProviderComparisonReport requires evaluations")
        if not 0.0 < self.target_coverage < 1.0:
            raise ValueError("target_coverage must be strictly between 0 and 1")
        names = [evaluation.provider for evaluation in self.evaluations]
        if len(names) != len(set(names)):
            raise ValueError("evaluations cannot contain duplicate providers")
        if self.selected_provider is not None and self.selected_provider not in names:
            raise ValueError("selected_provider must refer to an evaluation")
        object.__setattr__(self, "evaluations", tuple(self.evaluations))
        object.__setattr__(self, "score_weights", dict(self.score_weights))

    def to_dict(self, *, include_folds: bool = False) -> dict[str, Any]:
        return {
            "series_id": self.series_id,
            "horizon": self.horizon,
            "selected_provider": self.selected_provider,
            "target_coverage": self.target_coverage,
            "score_weights": dict(self.score_weights),
            "evaluations": [
                evaluation.to_dict(include_folds=include_folds)
                for evaluation in self.evaluations
            ],
        }


def compare_providers(
    values: Sequence[float] | np.ndarray,
    providers: Iterable[ForecastProvider],
    horizon: int,
    *,
    min_train_size: int | None = None,
    step: int = 1,
    quantiles: tuple[float, ...] = DEFAULT_QUANTILES,
    series_id: str | None = None,
    frequency: str = "W",
    target_coverage: float = 0.8,
    score_weights: Mapping[str, float] | None = None,
) -> ProviderComparisonReport:
    """Backtest candidates on identical folds and rank their evidence.

    A failed candidate is retained with ``status='failed'`` so one optional
    provider (for example a research checkpoint) cannot hide the performance
    of the remaining baselines.
    """

    candidates = tuple(providers)
    if not candidates:
        raise ValueError("compare_providers requires at least one provider")
    names = [provider.name for provider in candidates]
    if any(not name.strip() for name in names):
        raise ValueError("providers must have non-empty names")
    if len(names) != len(set(names)):
        raise ValueError("providers cannot contain duplicate names")
    if not 0.0 < target_coverage < 1.0:
        raise ValueError("target_coverage must be strictly between 0 and 1")

    weights = _validate_score_weights(score_weights or _DEFAULT_SCORE_WEIGHTS)
    evaluations: list[ProviderEvaluation] = []
    for provider in candidates:
        try:
            backtest = rolling_backtest(
                values,
                provider=provider,
                horizon=horizon,
                min_train_size=min_train_size,
                step=step,
                quantiles=quantiles,
                series_id=series_id,
                frequency=frequency,
            )
        except Exception as exc:  # Candidate failures are part of the report.
            evaluations.append(
                ProviderEvaluation(
                    provider=provider.name,
                    model_version=provider.version,
                    status="failed",
                    metrics={},
                    score=None,
                    rank=None,
                    error=f"{type(exc).__name__}: {exc}",
                )
            )
        else:
            evaluations.append(
                ProviderEvaluation(
                    provider=provider.name,
                    model_version=provider.version,
                    status="completed",
                    metrics=backtest.aggregate_metrics,
                    score=None,
                    rank=None,
                    backtest=backtest,
                )
            )

    completed = {
        evaluation.provider: evaluation.metrics
        for evaluation in evaluations
        if evaluation.status == "completed"
    }
    scores = _rank_scores(
        completed,
        target_coverage=target_coverage,
        weights=weights,
    )
    ranked_names = sorted(
        (name for name, score in scores.items() if score is not None),
        key=lambda name: (float(scores[name]), name),
    )
    ranks = {name: index + 1 for index, name in enumerate(ranked_names)}
    finalized = tuple(
        dataclasses.replace(
            evaluation,
            score=scores.get(evaluation.provider),
            rank=ranks.get(evaluation.provider),
        )
        for evaluation in evaluations
    )
    return ProviderComparisonReport(
        series_id=series_id,
        horizon=horizon,
        evaluations=finalized,
        selected_provider=ranked_names[0] if ranked_names else None,
        target_coverage=target_coverage,
        score_weights=weights,
    )


__all__ = [
    "ProviderComparisonReport",
    "ProviderEvaluation",
    "compare_providers",
]
