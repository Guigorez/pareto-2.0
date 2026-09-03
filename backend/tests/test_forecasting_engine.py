"""Tests for the model-agnostic Pareto Forecast Engine foundation."""

from __future__ import annotations

from datetime import date, timedelta

import numpy as np
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlmodel import SQLModel

from app.modules.forecasting import (
    DemandSeries,
    ForecastEngine,
    ForecastRequest,
    ForecastResult,
    ForecastService,
    SalesDemandRecord,
    StockSnapshot,
    aggregate_demand_series,
    is_terminal_sale_status,
    load_demand_series,
    load_inventory_snapshots,
    load_sales_demand_records,
    rolling_backtest,
)
from app.modules.forecasting.metrics import (
    evaluate_forecast,
    interval_coverage,
    mase,
    normalized_bias,
    pinball_loss,
    wape,
)
from app.modules.forecasting.providers import (
    MovingAverageProvider,
    SeasonalNaiveProvider,
)
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.inventory.models import Inventory, InventoryItemHistory
from app.modules.sales.models import Sale, SaleItem


def test_forecast_request_validates_horizon_and_covariate_lengths() -> None:
    with pytest.raises(ValueError, match="horizon"):
        ForecastRequest(target=[1, 2, 3], horizon=0)

    with pytest.raises(ValueError, match="past_covariates"):
        ForecastRequest(
            target=[1, 2, 3],
            horizon=2,
            past_covariates={"traffic": [1, 2]},
        )

    request = ForecastRequest(
        target=[1, np.nan, 3],
        horizon=2,
        future_covariates={"promotion": [0, 0, 1, 1, 1]},
    )
    assert request.context_length == 3
    assert request.target[1] != request.target[1]


def test_seasonal_naive_repeats_cycle_and_returns_ordered_quantiles() -> None:
    request = ForecastRequest(
        target=[10, 20, 30, 40, 10, 20, 30, 40],
        horizon=5,
    )
    result = SeasonalNaiveProvider(seasonal_periods=4).forecast(request)

    assert result.point_forecast.tolist() == [10, 20, 30, 40, 10]
    assert result.quantile_forecast.shape == (5, 9)
    assert np.all(np.diff(result.quantile_forecast, axis=1) >= -1e-9)
    assert result.to_dict()["quantiles"]["0.5"] == [10, 20, 30, 40, 10]


def test_providers_interpolate_missing_history_and_clamp_negative_forecast() -> None:
    request = ForecastRequest(target=[-5, np.nan, -3], horizon=3)
    result = MovingAverageProvider(window=2).forecast(request)

    assert result.point_forecast.tolist() == [0.0, 0.0, 0.0]
    assert np.isfinite(result.quantile_forecast).all()


def test_engine_routes_and_reports_unknown_provider() -> None:
    engine = ForecastEngine(providers=[SeasonalNaiveProvider(seasonal_periods=2)])
    assert engine.providers == ("seasonal_naive",)

    request = ForecastRequest(target=[1, 2, 1, 2], horizon=2)
    result = engine.forecast(request, provider="seasonal_naive")
    assert result.provider == "seasonal_naive"

    with pytest.raises(ValueError, match="Unknown forecast provider"):
        engine.forecast(request, provider="timesfm3")


def test_metrics_handle_zero_demand_and_compute_expected_values() -> None:
    assert wape([10, 20], [12, 18]) == pytest.approx(0.1333333333)
    assert normalized_bias([10, 20], [12, 18]) == pytest.approx(0.0)
    assert wape([0, 0], [0, 1]) is None
    assert mase(
        [12, 18], [10, 20], [10, 20, 10, 20], seasonal_period=1
    ) == pytest.approx(0.2)


def test_probabilistic_metrics_and_evaluate_forecast() -> None:
    request = ForecastRequest(target=[10, 12, 10, 12], horizon=2)
    result = SeasonalNaiveProvider(seasonal_periods=2).forecast(request)
    actual = np.asarray([10, 12], dtype=float)

    metrics = evaluate_forecast(
        actual, result, insample=request.target, seasonal_period=2
    )
    assert metrics["wape"] == pytest.approx(0.0)
    assert metrics["p10_p90_coverage"] == pytest.approx(1.0)
    assert (
        pinball_loss(actual, result.quantile_forecast, result.quantile_levels)
        is not None
    )
    assert interval_coverage(actual, [9, 11], [11, 13]) == pytest.approx(1.0)


def test_rolling_backtest_uses_only_past_values_and_aggregates_folds() -> None:
    values = np.asarray([10, 20, 10, 20] * 8, dtype=float)
    provider = SeasonalNaiveProvider(seasonal_periods=2)
    report = rolling_backtest(
        values,
        provider=provider,
        horizon=2,
        min_train_size=6,
        step=2,
        series_id="SKU-1",
    )

    assert len(report.folds) == 13
    assert report.provider == "seasonal_naive"
    assert report.aggregate_metrics["wape"] == pytest.approx(0.0)
    assert report.folds[0].origin == 6
    assert report.folds[0].result.series_id == "SKU-1"
    assert report.to_dict()["fold_count"] == 13


def test_weekly_series_fills_calendar_gaps_and_preserves_observed_mask() -> None:
    records = [
        SalesDemandRecord("SKU-1", "2026-01-05", 2),
        SalesDemandRecord("SKU-1", "2026-01-19", 5),
        SalesDemandRecord("SKU-2", "2026-01-12", 7),
    ]

    series = aggregate_demand_series(
        records,
        start_date="2026-01-05",
        end_date="2026-01-25",
        frequency="weekly",
    )

    sku = series["SKU-1"]
    assert isinstance(sku, DemandSeries)
    assert sku.dates == (
        date(2026, 1, 5),
        date(2026, 1, 12),
        date(2026, 1, 19),
    )
    assert sku.values.tolist() == [2.0, 0.0, 5.0]
    assert sku.observed == (True, False, True)
    assert sku.metadata["observed_periods"] == 2
    assert sku.metadata["calendar_periods"] == 3


def test_series_excludes_terminal_statuses_and_can_filter_channel() -> None:
    records = [
        {
            "sku": "SKU-1",
            "date": "2026-02-02",
            "quantity": 3,
            "status": "approved",
            "channel": "Loja",
        },
        {
            "sku": "SKU-1",
            "date": "2026-02-03",
            "quantity": 100,
            "status": "Pedido cancelado",
            "channel": "Loja",
        },
        {
            "sku": "SKU-1",
            "date": "2026-02-04",
            "quantity": 20,
            "status": "approved",
            "channel": "Marketplace",
        },
    ]

    series = aggregate_demand_series(
        records,
        start_date="2026-02-01",
        end_date="2026-02-08",
        channel="loja",
    )

    assert series["SKU-1"].values.tolist() == [0.0, 3.0]
    assert series["SKU-1"].metadata["excluded_terminal_records"] == 1
    assert series["SKU-1"].metadata["excluded_channel_records"] == 1
    assert is_terminal_sale_status("DEVOLVIDO")
    assert is_terminal_sale_status("REFUNDED")
    assert not is_terminal_sale_status("APROVADO")


def test_series_supports_daily_and_monthly_calendars_and_mapping_aliases() -> None:
    records = [
        {"code": "SKU-1", "issue_date": "2026-01-31", "qty": 2},
        {"code": "SKU-1", "issue_date": "2026-02-02", "qty": 3},
    ]

    daily = aggregate_demand_series(
        records,
        start_date="2026-01-31",
        end_date="2026-02-02",
        frequency="D",
    )["SKU-1"]
    monthly = aggregate_demand_series(records, frequency="M")["SKU-1"]

    assert daily.values.tolist() == [2.0, 0.0, 3.0]
    assert monthly.dates[0].isoformat() == "2026-01-01"
    assert monthly.values.tolist() == [2.0, 3.0]


def test_series_marks_stockout_periods_without_conflating_unknown_stock_data() -> None:
    records = [
        SalesDemandRecord("SKU-1", "2026-04-06", 0),
        SalesDemandRecord("SKU-1", "2026-04-20", 4),
    ]
    snapshots = [
        StockSnapshot("SKU-1", "2026-04-06", quantity=0),
        StockSnapshot("SKU-1", "2026-04-20", quantity=8, reserved=2),
    ]

    series = aggregate_demand_series(
        records,
        start_date="2026-04-06",
        end_date="2026-04-26",
        stock_snapshots=snapshots,
    )["SKU-1"]

    assert series.values.tolist() == [0.0, 0.0, 4.0]
    assert series.observed == (True, False, True)
    assert series.stockout == (True, None, False)
    assert series.stockout_periods == 1
    assert series.unknown_stock_periods == 1
    assert series.to_dict()["stockout"] == [True, None, False]


def test_series_rejects_invalid_ranges_and_non_finite_outputs() -> None:
    with pytest.raises(ValueError, match="start_date"):
        aggregate_demand_series(
            [SalesDemandRecord("SKU-1", "2026-01-02", 1)],
            start_date="2026-01-03",
            end_date="2026-01-02",
        )

    with pytest.raises(ValueError, match="infinite"):
        SalesDemandRecord("SKU-1", "2026-01-02", np.inf)


def test_forecast_service_combines_provider_result_and_backtest() -> None:
    records = [
        SalesDemandRecord(
            "SKU-1",
            date(2026, 1, 5) + timedelta(weeks=index),
            10 + (index % 2) * 3,
        )
        for index in range(20)
    ]
    series = aggregate_demand_series(
        records,
        start_date="2026-01-05",
        end_date="2026-05-17",
    )["SKU-1"]
    service = ForecastService(
        ForecastEngine(providers=[SeasonalNaiveProvider(seasonal_periods=2)])
    )

    run = service.forecast_series(
        series,
        horizon=2,
        provider="seasonal_naive",
        min_train_size=6,
        step=2,
    )

    assert run.provider == "seasonal_naive"
    assert run.result.horizon == 2
    assert run.backtest is not None
    assert run.metadata["backtest_status"] == "completed"
    assert run.metadata["backtest_fold_count"] == len(run.backtest.folds)
    assert run.to_dict()["forecast"]["provider"] == "seasonal_naive"


def test_forecast_service_marks_short_history_without_failing_forecast() -> None:
    series = aggregate_demand_series(
        [
            SalesDemandRecord("SKU-1", "2026-06-01", 4),
            SalesDemandRecord("SKU-1", "2026-06-08", 5),
            SalesDemandRecord("SKU-1", "2026-06-15", 6),
        ],
        start_date="2026-06-01",
        end_date="2026-06-15",
    )["SKU-1"]

    run = ForecastService().forecast_series(series, horizon=2)

    assert run.backtest is None
    assert run.metadata["backtest_status"] == "skipped_insufficient_history"
    assert run.result.point_forecast.size == 2


@pytest.mark.asyncio
async def test_repository_prefers_sale_items_and_falls_back_to_legacy_json() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(
            lambda sync_connection: SQLModel.metadata.create_all(
                sync_connection,
                tables=[
                    Sale.__table__,
                    SaleItem.__table__,
                    MarketplaceSalesUpload.__table__,
                    InventoryItemHistory.__table__,
                ],
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with sessions() as session:
        normalized_sale = Sale(
            company_id=1,
            erp_order_id=101,
            issue_date=date(2026, 3, 2),
            total_value=100.0,
            channel="Loja",
            status="APPROVED",
            items="[]",
        )
        legacy_sale = Sale(
            company_id=1,
            erp_order_id=102,
            issue_date=date(2026, 3, 9),
            total_value=50.0,
            channel="Loja",
            status="APPROVED",
            items='[{"code": "101", "quantity": 4}]',
        )
        cancelled_sale = Sale(
            company_id=1,
            erp_order_id=103,
            issue_date=date(2026, 3, 9),
            total_value=500.0,
            channel="Loja",
            status="Pedido cancelado",
            items='[{"code": "101", "quantity": 40}]',
        )
        session.add_all([normalized_sale, legacy_sale, cancelled_sale])
        await session.flush()
        session.add(
            SaleItem(
                sale_id=normalized_sale.id,
                company_id=1,
                code="101",
                quantity=2,
            )
        )
        session.add_all(
            [
                InventoryItemHistory(
                    company_id=1,
                    material_id=101,
                    snapshot_date=date(2026, 3, 2),
                    quantity=0,
                    reserved=0,
                ),
                InventoryItemHistory(
                    company_id=1,
                    material_id=101,
                    snapshot_date=date(2026, 3, 9),
                    quantity=8,
                    reserved=2,
                ),
            ]
        )
        await session.commit()

        records = await load_sales_demand_records(
            session,
            1,
            "2026-03-01",
            "2026-03-15",
        )
        series = await load_demand_series(
            session,
            1,
            "2026-03-01",
            "2026-03-15",
            frequency="W",
        )

    assert [(record.order_id, record.quantity) for record in records] == [
        (101, 2.0),
        (102, 4.0),
    ]
    assert series["101"].values.tolist() == [0.0, 2.0, 4.0]
    assert series["101"].stockout == (None, True, False)
    assert series["101"].metadata["excluded_terminal_records"] == 1
    await engine.dispose()


@pytest.mark.asyncio
async def test_repository_resolves_commercial_sku_and_stockout() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(
            lambda sync_connection: SQLModel.metadata.create_all(
                sync_connection,
                tables=[
                    Sale.__table__,
                    SaleItem.__table__,
                    MarketplaceSalesUpload.__table__,
                    Inventory.__table__,
                    InventoryItemHistory.__table__,
                ],
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with sessions() as session:
        session.add(
            Inventory(
                company_id=1,
                material_id=210,
                sku="SKU-AIR-210   ",
                product_name="Air Fryer",
            )
        )
        sale = Sale(
            company_id=1,
            erp_order_id=501,
            issue_date=date(2026, 3, 2),
            total_value=250.0,
            channel="Shopee",
            status="APPROVED",
            items="[]",
        )
        session.add(sale)
        await session.flush()
        session.add(
            SaleItem(
                sale_id=sale.id,
                company_id=1,
                code="210",  # ERP stores material_id as code
                quantity=5,
            )
        )
        session.add(
            InventoryItemHistory(
                company_id=1,
                material_id=210,
                snapshot_date=date(2026, 3, 2),
                quantity=0,
                reserved=0,
            )
        )
        await session.commit()

        # Query by commercial SKU
        series = await load_demand_series(
            session,
            1,
            "2026-03-01",
            "2026-03-08",
            frequency="W",
            sku="SKU-AIR-210",
        )

    assert "SKU-AIR-210" in series
    assert series["SKU-AIR-210"].values.tolist() == [0.0, 5.0]
    assert series["SKU-AIR-210"].stockout == (None, True)
    await engine.dispose()


@pytest.mark.asyncio
async def test_load_inventory_snapshots_infers_omitted_stockouts() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(
            lambda sync_connection: SQLModel.metadata.create_all(
                sync_connection,
                tables=[InventoryItemHistory.__table__],
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with sessions() as session:
        # Day 1: material 101 and 102 are both in stock
        # Day 2: material 101 is in stock, material 102 ran out of stock and was omitted by sync
        session.add_all(
            [
                InventoryItemHistory(
                    company_id=1,
                    material_id=101,
                    snapshot_date=date(2026, 3, 2),
                    quantity=15,
                    reserved=0,
                ),
                InventoryItemHistory(
                    company_id=1,
                    material_id=102,
                    snapshot_date=date(2026, 3, 2),
                    quantity=8,
                    reserved=0,
                ),
                InventoryItemHistory(
                    company_id=1,
                    material_id=101,
                    snapshot_date=date(2026, 3, 3),
                    quantity=12,
                    reserved=0,
                ),
            ]
        )
        await session.commit()

        # Load snapshots for material 102 with omission inference
        snapshots = await load_inventory_snapshots(
            session,
            1,
            "2026-03-01",
            "2026-03-04",
            material_ids={102},
            infer_omitted_stockouts=True,
        )

    # 2 snapshots for material 102:
    # 2026-03-02: quantity 8, stockout False
    # 2026-03-03: inferred quantity 0.0, stockout True
    assert len(snapshots) == 2
    assert snapshots[0].timestamp == date(2026, 3, 2)
    assert snapshots[0].quantity == 8.0
    assert not snapshots[0].is_stockout()

    assert snapshots[1].timestamp == date(2026, 3, 3)
    assert snapshots[1].quantity == 0.0
    assert snapshots[1].is_stockout()
    assert snapshots[1].metadata.get("inferred_stockout") is True

    await engine.dispose()


def test_demand_series_uncensors_stockouts_and_service_uses_it() -> None:
    dates = tuple(date(2026, 1, 5) + timedelta(weeks=i) for i in range(10))
    values = np.array(
        [10.0, 10.0, 10.0, 10.0, 10.0, 0.0, 0.0, 0.0, 10.0, 10.0],
        dtype=np.float64,
    )
    observed = (True,) * 10
    stockout = (False, False, False, False, False, True, True, True, False, False)

    series = DemandSeries(
        series_id="SKU-UNCENSOR-1",
        dates=dates,
        values=values,
        frequency="W",
        observed=observed,
        stockout=stockout,
    )

    assert series.stockout_periods == 3
    uncensored = series.uncensored_values(window=4)
    assert np.allclose(uncensored, 10.0)
    assert series.values[5] == 0.0

    service = ForecastService()
    run = service.forecast_series(
        series,
        horizon=2,
        provider="moving_average",
        uncensor_stockouts=True,
        run_backtest=False,
    )
    assert run.metadata["uncensored_stockouts"] is True
    assert np.allclose(run.result.point_forecast, 10.0)


def test_uncensoring_is_causal_by_default() -> None:
    dates = tuple(date(2026, 1, 5) + timedelta(weeks=i) for i in range(3))
    series = DemandSeries(
        series_id="SKU-CAUSAL-1",
        dates=dates,
        values=np.array([0.0, 0.0, 100.0]),
        frequency="W",
        observed=(True, True, True),
        stockout=(True, False, False),
    )

    causal = series.uncensored_values()
    retrospective = series.uncensored_values(allow_future=True)
    assert causal[0] == 0.0
    assert retrospective[0] == 100.0


def test_aggregate_demand_series_computes_and_forward_fills_prices() -> None:
    records = [
        SalesDemandRecord(
            series_id="SKU-PRICE-1",
            timestamp=date(2026, 1, 5),
            quantity=2.0,
            metadata={"price": 100.0},
        ),
        SalesDemandRecord(
            series_id="SKU-PRICE-1",
            timestamp=date(2026, 1, 6),
            quantity=3.0,
            metadata={"price": 110.0},
        ),
        SalesDemandRecord(
            series_id="SKU-PRICE-1",
            timestamp=date(2026, 1, 19),
            quantity=5.0,
            metadata={"price": 120.0},
        ),
    ]

    series_map = aggregate_demand_series(
        records,
        start_date="2026-01-05",
        end_date="2026-01-25",
        frequency="W",
    )
    assert "SKU-PRICE-1" in series_map
    series = series_map["SKU-PRICE-1"]
    assert len(series.dates) == 3
    assert len(series.prices) == 3
    assert np.isclose(series.prices[0], 106.0)
    assert np.isclose(series.prices[1], 106.0)
    assert np.isclose(series.prices[2], 120.0)
    assert len(series.relative_prices) == 3
    assert np.isclose(series.relative_prices[0], 106.0 / 106.0)
    assert np.isclose(series.relative_prices[2], 120.0 / 106.0)
