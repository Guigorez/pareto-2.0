"""Tests for ForecastAccuracyMonitor: shadow mode realization and drift detection."""

from __future__ import annotations

from datetime import date, timedelta
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlmodel import SQLModel, select

from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.forecasting.accuracy_monitor import ForecastAccuracyMonitor
from app.modules.forecasting.models import (
    ForecastAlertRecord,
    ForecastDecisionRecord,
    ForecastMetricRecord,
    ForecastPointRecord,
    ForecastRunRecord,
)
from app.modules.sales.models import Sale, SaleItem


async def _create_test_session():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: SQLModel.metadata.create_all(
                sync_conn,
                tables=[
                    MarketplaceSalesUpload.__table__,
                    ForecastRunRecord.__table__,
                    ForecastPointRecord.__table__,
                    ForecastMetricRecord.__table__,
                    ForecastDecisionRecord.__table__,
                    ForecastAlertRecord.__table__,
                    Sale.__table__,
                    SaleItem.__table__,
                ],
            )
        )
    session_factory = async_sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )
    return engine, session_factory


@pytest.mark.asyncio
async def test_shadow_accuracy_empty_points() -> None:
    engine, session_factory = await _create_test_session()
    async with session_factory() as session:
        monitor = ForecastAccuracyMonitor()
        report = await monitor.evaluate_shadow_accuracy(session, company_id=999)

        assert report.total_points_evaluated == 0
        assert report.drift_detected is False
        assert report.drift_severity == "none"
        assert report.active_drift_alerts_created == 0
    await engine.dispose()


@pytest.mark.asyncio
async def test_shadow_accuracy_resolves_sales_and_detects_drift() -> None:
    engine, session_factory = await _create_test_session()
    async with session_factory() as async_test_session:
        company_id = 42
        today = date.today()

        # 1. Create a past completed ForecastRunRecord
        run = ForecastRunRecord(
            company_id=company_id,
            series_id="SKU-DRIFT-TEST",
            provider="seasonal_naive",
            model_version="1.0.0",
            frequency="W",
            horizon=2,
            start_date=today - timedelta(days=60),
            end_date=today - timedelta(days=21),
        )
        async_test_session.add(run)
        await async_test_session.flush()

        # 2. Add two past points (period_date + 6 <= today) with point_forecast = 100
        p1_date = today - timedelta(days=20)
        p2_date = today - timedelta(days=13)

        p1 = ForecastPointRecord(
            run_id=run.id,
            company_id=company_id,
            series_id="SKU-DRIFT-TEST",
            period_index=0,
            period_date=p1_date,
            point_forecast=100.0,
            p10=80.0,
            p50=100.0,
            p90=120.0,
            actual_value=None,  # to be resolved from sales
        )
        p2 = ForecastPointRecord(
            run_id=run.id,
            company_id=company_id,
            series_id="SKU-DRIFT-TEST",
            period_index=1,
            period_date=p2_date,
            point_forecast=100.0,
            p10=80.0,
            p50=100.0,
            p90=120.0,
            actual_value=None,
        )
        async_test_session.add(p1)
        async_test_session.add(p2)
        await async_test_session.flush()

        # 3. Create real sales for these periods totaling 50 units (actual < forecast -> severe overforecasting)
        # p1 week: 30 units
        sale1 = Sale(
            company_id=company_id,
            erp_order_id=9001,
            issue_date=p1_date + timedelta(days=1),
            total_value=300.0,
            channel="Mercado Livre",
            status="entregue",
        )
        async_test_session.add(sale1)
        await async_test_session.flush()
        item1 = SaleItem(
            sale_id=sale1.id,
            company_id=company_id,
            code="SKU-DRIFT-TEST",
            quantity=30.0,
            price=10.0,
        )
        async_test_session.add(item1)

        # p2 week: 20 units
        sale2 = Sale(
            company_id=company_id,
            erp_order_id=9002,
            issue_date=p2_date + timedelta(days=2),
            total_value=200.0,
            channel="Mercado Livre",
            status="entregue",
        )
        async_test_session.add(sale2)
        await async_test_session.flush()
        item2 = SaleItem(
            sale_id=sale2.id,
            company_id=company_id,
            code="SKU-DRIFT-TEST",
            quantity=20.0,
            price=10.0,
        )
        async_test_session.add(item2)
        await async_test_session.commit()

        # 4. Evaluate accuracy
        monitor = ForecastAccuracyMonitor()
        report = await monitor.evaluate_shadow_accuracy(
            async_test_session, company_id=company_id, lookback_days=60
        )

        # Total forecast = 200, Total actual = 50
        assert report.total_points_evaluated == 2
        assert report.total_forecast_units == 200.0
        assert report.total_actual_units == 50.0
        # WAPE = |50 - 200| / 50 = 150 / 50 = 3.0 (300%)
        assert report.realized_wape == pytest.approx(3.0)
        # Bias = (200 - 50) / 50 = +3.0 (+300% overforecasting)
        assert report.realized_bias == pytest.approx(3.0)
        # Drift must be flagged
        assert report.drift_detected is True
        assert report.drift_severity == "critical"
        assert report.active_drift_alerts_created == 1

        # Verify that point.actual_value was populated in the database
        await async_test_session.refresh(p1)
        await async_test_session.refresh(p2)
        assert p1.actual_value == 30.0
        assert p2.actual_value == 20.0

        # Verify that a ForecastAlertRecord was created with alert_type="forecast_drift"
        alert_stmt = select(ForecastAlertRecord).where(
            ForecastAlertRecord.company_id == company_id,
            ForecastAlertRecord.alert_type == "forecast_drift",
        )
        alert = (await async_test_session.execute(alert_stmt)).scalar_one()
        assert alert.severity == "critical"
        assert alert.status == "active"
        assert "Drift global detectado" in alert.suggested_action

    await engine.dispose()
