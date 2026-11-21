"""Application service that combines data, providers and backtesting."""

from __future__ import annotations

import dataclasses
import hashlib
import json
from collections.abc import Mapping
from datetime import date, datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from .backtesting import BacktestReport, rolling_backtest
from .calendar import build_retail_calendar_covariates
from .decision_engine import (
    InventoryPolicy,
    PurchaseRecommendation,
    recommend_purchase as build_purchase_recommendation,
)
from .engine import ForecastEngine
from .repository import load_demand_series
from .selection import ProviderComparisonReport, compare_providers
from .schemas import DEFAULT_QUANTILES, ForecastRequest, ForecastResult
from .series import DemandSeries, future_periods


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
        seasonal_period: int | None = None,
        run_backtest: bool = True,
        min_train_size: int | None = None,
        step: int = 1,
        uncensor_stockouts: bool = True,
    ) -> ForecastRun:
        """Forecast one prepared series and attach reproducible diagnostics."""

        is_uncensored = bool(uncensor_stockouts and series.stockout_periods > 0)
        target = (
            series.uncensored_values(allow_future=False)
            if is_uncensored
            else series.values
        )

        past_covariates = (
            {"relative_price": series.relative_prices}
            if series.relative_prices
            and len(series.relative_prices) == series.context_length
            else None
        )

        future_covariates = (
            build_retail_calendar_covariates(
                series.dates,
                horizon=horizon,
                frequency=series.frequency,
            )
            if series.dates
            else None
        )

        request = ForecastRequest(
            target=target,
            horizon=horizon,
            quantiles=quantiles,
            series_id=series.series_id,
            frequency=series.frequency,
            seasonal_period=seasonal_period,
            past_covariates=past_covariates,
            future_covariates=future_covariates,
            metadata={
                "series_frequency": series.frequency,
                "observed_periods": series.observed_periods,
                "calendar_periods": series.context_length,
                "stockout_periods": series.stockout_periods,
                "unknown_stock_periods": series.unknown_stock_periods,
                "uncensored_stockouts": is_uncensored,
                "uncensoring_mode": "causal_preceding_only" if is_uncensored else None,
                "has_price_covariates": past_covariates is not None,
                "has_future_covariates": future_covariates is not None,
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
            "uncensored_stockouts": is_uncensored,
            "input_snapshot_sha256": hashlib.sha256(
                json.dumps(
                    {
                        "series_id": series.series_id,
                        "dates": [item.isoformat() for item in series.dates],
                        "values": series.values.tolist(),
                        "observed": list(series.observed),
                        "stockout": list(series.stockout),
                    },
                    sort_keys=True,
                    separators=(",", ":"),
                ).encode("utf-8")
            ).hexdigest(),
        }

        if run_backtest:
            effective_min_train = (
                min_train_size if min_train_size is not None else max(horizon * 2, 8)
            )
            required_observations = effective_min_train + horizon
            if series.context_length >= required_observations:
                backtest = rolling_backtest(
                    target,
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
        uncensor_stockouts: bool = True,
    ) -> ForecastComparisonRun:
        """Compare enabled providers on identical rolling-origin folds."""

        provider_names = providers or self.engine.providers
        candidate_providers = tuple(
            self.engine.get_provider(name) for name in provider_names
        )
        is_uncensored = bool(uncensor_stockouts and series.stockout_periods > 0)
        target = (
            series.uncensored_values(allow_future=False)
            if is_uncensored
            else series.values
        )

        comparison = compare_providers(
            target,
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
                "uncensored_stockouts": is_uncensored,
                "uncensoring_mode": "causal_preceding_only" if is_uncensored else None,
            },
        )

    async def load_series(
        self,
        session: AsyncSession,
        company_id: int,
        start_date: date | datetime | str,
        end_date: date | datetime | str,
        *,
        sku: str,
        frequency: str = "W",
        channel: str | None = None,
        include_empty: bool = True,
        include_terminal_statuses: bool = False,
    ) -> DemandSeries | None:
        """Load a single DemandSeries from the persistence layer."""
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
        return series_map.get(str(sku).strip())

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
        seasonal_period: int | None = None,
        include_empty: bool = True,
        include_terminal_statuses: bool = False,
        run_backtest: bool = True,
        min_train_size: int | None = None,
        step: int = 1,
        uncensor_stockouts: bool = True,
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
        import asyncio

        return await asyncio.to_thread(
            self.forecast_series,
            series,
            horizon,
            provider=provider,
            quantiles=quantiles,
            seasonal_period=seasonal_period,
            run_backtest=run_backtest,
            min_train_size=min_train_size,
            step=step,
            uncensor_stockouts=uncensor_stockouts,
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
        uncensor_stockouts: bool = True,
    ) -> ForecastComparisonRun:
        """Load one tenant/SKU series and compare its requested providers."""
        import asyncio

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
        return await asyncio.to_thread(
            self.compare_series,
            series,
            horizon,
            providers=providers,
            quantiles=quantiles,
            min_train_size=min_train_size,
            step=step,
            target_coverage=target_coverage,
            uncensor_stockouts=uncensor_stockouts,
        )

    @staticmethod
    async def persist_forecast_run(
        session: AsyncSession,
        company_id: int,
        run: ForecastRun,
        *,
        start_date: date,
        end_date: date,
        execution_time_ms: float | None = None,
        commit: bool = True,
    ):
        """Persist a forecast run and its points/metrics to the database."""
        from .models import (
            ForecastMetricRecord,
            ForecastPointRecord,
            ForecastRunRecord,
        )

        p10_idx = (
            run.result.quantile_levels.index(0.1)
            if 0.1 in run.result.quantile_levels
            else None
        )
        p50_idx = (
            run.result.quantile_levels.index(0.5)
            if 0.5 in run.result.quantile_levels
            else None
        )
        p90_idx = (
            run.result.quantile_levels.index(0.9)
            if 0.9 in run.result.quantile_levels
            else None
        )

        record = ForecastRunRecord(
            company_id=company_id,
            series_id=run.series.series_id,
            provider=run.result.provider,
            model_version=run.result.model_version,
            frequency=run.series.frequency,
            horizon=run.result.horizon,
            start_date=start_date,
            end_date=end_date,
            execution_time_ms=execution_time_ms,
            metadata_json=json.dumps(dict(run.metadata), default=str),
        )
        session.add(record)
        await session.flush()

        dates = future_periods(
            run.series.dates[-1], run.series.frequency, run.result.horizon
        )
        for i, dt in enumerate(dates):
            point = ForecastPointRecord(
                run_id=record.id,
                company_id=company_id,
                series_id=run.series.series_id,
                period_index=i,
                period_date=dt,
                point_forecast=float(run.result.point_forecast[i]),
                p10=(
                    float(run.result.quantile_forecast[i, p10_idx])
                    if p10_idx is not None
                    else None
                ),
                p50=(
                    float(run.result.quantile_forecast[i, p50_idx])
                    if p50_idx is not None
                    else None
                ),
                p90=(
                    float(run.result.quantile_forecast[i, p90_idx])
                    if p90_idx is not None
                    else None
                ),
            )
            session.add(point)

        if run.backtest and run.backtest.aggregate_metrics:
            for metric_name, val in run.backtest.aggregate_metrics.items():
                if val is not None:
                    metric_row = ForecastMetricRecord(
                        run_id=record.id,
                        company_id=company_id,
                        metric_name=metric_name,
                        metric_value=float(val),
                        fold_count=len(run.backtest.folds),
                    )
                    session.add(metric_row)

        if commit:
            await session.commit()
        await session.refresh(record)
        return record

    @staticmethod
    async def persist_purchase_decision(
        session: AsyncSession,
        company_id: int,
        run_record_id: int,
        series_id: str,
        recommendation: PurchaseRecommendation,
        policy: InventoryPolicy,
        *,
        commit: bool = True,
    ):
        """Persist a consultative replenishment decision linked to a forecast run."""
        from .models import ForecastDecisionRecord

        decision = ForecastDecisionRecord(
            run_id=run_record_id,
            company_id=company_id,
            series_id=series_id,
            status=recommendation.status,
            current_stock=float(policy.current_stock),
            stock_position=float(recommendation.stock_position),
            expected_demand=float(recommendation.expected_demand),
            service_level_demand=float(recommendation.service_level_demand),
            safety_stock=float(recommendation.safety_stock),
            suggested_quantity=float(recommendation.suggested_quantity),
            stockout_probability=float(recommendation.stockout_probability),
            likely_stockout_period=recommendation.likely_stockout_period,
            likely_stockout_date=recommendation.likely_stockout_date,
            requires_approval=recommendation.requires_approval,
            reorder_point=recommendation.reorder_point,
            target_stock=recommendation.target_stock,
            economic_order_quantity=recommendation.economic_order_quantity,
            cost_price=recommendation.cost_price,
            estimated_order_value=recommendation.estimated_order_value,
            supplier_id=recommendation.supplier_id,
            supplier_name=recommendation.supplier_name,
            metadata_json=json.dumps(
                {
                    "recommendation": recommendation.metadata,
                    "frequency": policy.frequency,
                    "inbound_by_period": list(policy.inbound_by_period),
                    "cbm_per_unit": policy.cbm_per_unit,
                    "weight_kg_per_unit": policy.weight_kg_per_unit,
                },
                default=str,
            ),
        )
        session.add(decision)
        await session.flush()
        if commit:
            await session.commit()
        await session.refresh(decision)
        return decision


__all__ = ["ForecastComparisonRun", "ForecastRun", "ForecastService"]
