"""Application service that combines data, providers and backtesting."""

from __future__ import annotations

import dataclasses
from collections.abc import Mapping
from datetime import date, datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from .backtesting import BacktestReport, rolling_backtest
from .decision_engine import (
    InventoryPolicy,
    PurchaseRecommendation,
    recommend_purchase as build_purchase_recommendation,
)
from .engine import ForecastEngine
from .repository import load_demand_series
from .selection import ProviderComparisonReport, compare_providers
from .schemas import DEFAULT_QUANTILES, ForecastRequest, ForecastResult
from .series import DemandSeries


@dataclasses.dataclass(frozen=True)
class ForecastRun:
    """One auditable execution, including optional out-of-sample evidence."""

    series: DemandSeries
    result: ForecastResult
    backtest: BacktestReport | None
    metadata: Mapping[str, Any] = dataclasses.field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.series.series_id != self.result.series_id:
            raise ValueError("series and result must refer to the same series_id")
        object.__setattr__(self, "metadata", dict(self.metadata))

    @property
    def provider(self) -> str:
        return self.result.provider

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-friendly payload for a future API or agent tool."""

        return {
            "series": self.series.to_dict(),
            "forecast": self.result.to_dict(),
            "backtest": self.backtest.to_dict() if self.backtest else None,
            "metadata": dict(self.metadata),
        }


@dataclasses.dataclass(frozen=True)
class ForecastComparisonRun:
    """One series plus evidence comparing the enabled providers."""

    series: DemandSeries
    comparison: ProviderComparisonReport
    metadata: Mapping[str, Any] = dataclasses.field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.comparison.series_id != self.series.series_id:
            raise ValueError("series and comparison must refer to the same series_id")
        object.__setattr__(self, "metadata", dict(self.metadata))

    def to_dict(self, *, include_folds: bool = False) -> dict[str, Any]:
        return {
            "series": self.series.to_dict(),
            "comparison": self.comparison.to_dict(include_folds=include_folds),
            "metadata": dict(self.metadata),
        }


class ForecastService:
    """Orchestrate a provider without coupling it to FastAPI or persistence."""

    def __init__(self, engine: ForecastEngine | None = None) -> None:
        self.engine = engine or ForecastEngine()

    def forecast_series(
        self,
        series: DemandSeries,
        horizon: int,
        *,
        provider: str = "seasonal_naive",
        quantiles: tuple[float, ...] = DEFAULT_QUANTILES,
        run_backtest: bool = True,
        min_train_size: int | None = None,
        step: int = 1,
    ) -> ForecastRun:
        """Forecast one prepared series and attach reproducible diagnostics."""

        request = ForecastRequest(
            target=series.values,
            horizon=horizon,
            quantiles=quantiles,
            series_id=series.series_id,
            frequency=series.frequency,
            metadata={
                "series_frequency": series.frequency,
                "observed_periods": series.observed_periods,
                "calendar_periods": series.context_length,
                "stockout_periods": series.stockout_periods,
                "unknown_stock_periods": series.unknown_stock_periods,
            },
        )
        result = self.engine.forecast(request, provider=provider)

        backtest: BacktestReport | None = None
        run_metadata: dict[str, Any] = {
            "backtest_requested": run_backtest,
            "history_length": series.context_length,
            "observed_periods": series.observed_periods,
            "observed_ratio": (
                series.observed_periods / series.context_length
                if series.context_length
                else 0.0
            ),
            "stockout_periods": series.stockout_periods,
            "unknown_stock_periods": series.unknown_stock_periods,
        }

        if run_backtest:
            effective_min_train = (
                min_train_size if min_train_size is not None else max(horizon * 2, 8)
            )
            required_observations = effective_min_train + horizon
            if series.context_length >= required_observations:
                backtest = rolling_backtest(
                    series.values,
                    provider=self.engine.get_provider(provider),
                    horizon=horizon,
                    min_train_size=min_train_size,
                    step=step,
                    quantiles=quantiles,
                    series_id=series.series_id,
                    frequency=series.frequency,
                )
                run_metadata["backtest_status"] = "completed"
                run_metadata["backtest_fold_count"] = len(backtest.folds)
            else:
                run_metadata["backtest_status"] = "skipped_insufficient_history"
                run_metadata["backtest_required_observations"] = required_observations
        else:
            run_metadata["backtest_status"] = "disabled"

        return ForecastRun(
            series=series,
            result=result,
            backtest=backtest,
            metadata=run_metadata,
        )

    @staticmethod
    def recommend_purchase(
        run: ForecastRun,
        policy: InventoryPolicy,
        *,
        future_dates: list[date] | tuple[date, ...] | None = None,
    ) -> PurchaseRecommendation:
        """Build a read-only replenishment signal from an existing forecast."""

        return build_purchase_recommendation(
            run.result,
            policy,
            future_dates=future_dates,
        )

    def compare_series(
        self,
        series: DemandSeries,
        horizon: int,
        *,
        providers: tuple[str, ...] | None = None,
        quantiles: tuple[float, ...] = DEFAULT_QUANTILES,
        min_train_size: int | None = None,
        step: int = 1,
        target_coverage: float = 0.8,
    ) -> ForecastComparisonRun:
        """Compare enabled providers on identical rolling-origin folds."""

        provider_names = providers or self.engine.providers
        candidate_providers = tuple(
            self.engine.get_provider(name) for name in provider_names
        )
        comparison = compare_providers(
            series.values,
            candidate_providers,
            horizon,
            quantiles=quantiles,
            min_train_size=min_train_size,
            step=step,
            series_id=series.series_id,
            frequency=series.frequency,
            target_coverage=target_coverage,
        )
        return ForecastComparisonRun(
            series=series,
            comparison=comparison,
            metadata={
                "history_length": series.context_length,
                "observed_periods": series.observed_periods,
                "observed_ratio": (
                    series.observed_periods / series.context_length
                    if series.context_length
                    else 0.0
                ),
                "stockout_periods": series.stockout_periods,
                "unknown_stock_periods": series.unknown_stock_periods,
            },
        )

    async def forecast_from_repository(
        self,
        session: AsyncSession,
        company_id: int,
        start_date: date | datetime | str,
        end_date: date | datetime | str,
        horizon: int,
        *,
        sku: str,
        provider: str = "seasonal_naive",
        frequency: str = "W",
        channel: str | None = None,
        quantiles: tuple[float, ...] = DEFAULT_QUANTILES,
        include_empty: bool = True,
        include_terminal_statuses: bool = False,
        run_backtest: bool = True,
        min_train_size: int | None = None,
        step: int = 1,
    ) -> ForecastRun:
        """Load one tenant/SKU series and execute the same service flow."""

        if not str(sku).strip():
            raise ValueError("sku cannot be empty")
        series_map = await load_demand_series(
            session,
            company_id,
            start_date,
            end_date,
            frequency=frequency,
            sku=sku,
            channel=channel,
            include_empty=include_empty,
            include_terminal_statuses=include_terminal_statuses,
        )
        normalized_sku = str(sku).strip()
        try:
            series = series_map[normalized_sku]
        except KeyError as exc:
            raise ValueError(
                f"no demand history found for company {company_id} and SKU {normalized_sku!r}"
            ) from exc
        return self.forecast_series(
            series,
            horizon,
            provider=provider,
            quantiles=quantiles,
            run_backtest=run_backtest,
            min_train_size=min_train_size,
            step=step,
        )

    async def compare_from_repository(
        self,
        session: AsyncSession,
        company_id: int,
        start_date: date | datetime | str,
        end_date: date | datetime | str,
        horizon: int,
        *,
        sku: str,
        providers: tuple[str, ...] | None = None,
        frequency: str = "W",
        channel: str | None = None,
        quantiles: tuple[float, ...] = DEFAULT_QUANTILES,
        include_empty: bool = True,
        include_terminal_statuses: bool = False,
        min_train_size: int | None = None,
        step: int = 1,
        target_coverage: float = 0.8,
    ) -> ForecastComparisonRun:
        """Load one tenant/SKU series and compare its requested providers."""

        if not str(sku).strip():
            raise ValueError("sku cannot be empty")
        series_map = await load_demand_series(
            session,
            company_id,
            start_date,
            end_date,
            frequency=frequency,
            sku=sku,
            channel=channel,
            include_empty=include_empty,
            include_terminal_statuses=include_terminal_statuses,
        )
        normalized_sku = str(sku).strip()
        try:
            series = series_map[normalized_sku]
        except KeyError as exc:
            raise ValueError(
                f"no demand history found for company {company_id} and SKU {normalized_sku!r}"
            ) from exc
        return self.compare_series(
            series,
            horizon,
            providers=providers,
            quantiles=quantiles,
            min_train_size=min_train_size,
            step=step,
            target_coverage=target_coverage,
        )


__all__ = ["ForecastComparisonRun", "ForecastRun", "ForecastService"]
