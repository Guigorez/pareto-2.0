"""Tests for SQLModel persistence of forecast runs, points and decisions."""

from __future__ import annotations

from datetime import date, datetime, timedelta

import numpy as np
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlmodel import SQLModel, select

from app.modules.forecasting import (
    DemandSeries,
    ForecastDecisionRecord,
    ForecastMetricRecord,
    ForecastPointRecord,
    ForecastRunRecord,
    ForecastService,
    InventoryPolicy,
)


@pytest.mark.asyncio
async def test_persist_forecast_run_and_decision() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: SQLModel.metadata.create_all(
                sync_conn,
                tables=[
                    ForecastRunRecord.__table__,
                    ForecastPointRecord.__table__,
                    ForecastMetricRecord.__table__,
                    ForecastDecisionRecord.__table__,
                ],
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    service = ForecastService()

    dates = tuple(
        date(2026, 1, 5) + np.timedelta64(i * 7, "D").astype("timedelta64[D]").item()
        for i in range(16)
    )
    values = np.array([10.0 + i for i in range(16)], dtype=np.float64)
    series = DemandSeries(
        series_id="SKU-PERSIST-1",
        dates=dates,
        values=values,
        frequency="W",
        observed=(True,) * 16,
    )

    run = service.forecast_series(
        series,
        horizon=4,
        provider="moving_average",
        run_backtest=True,
        min_train_size=8,
    )

    async with sessions() as session:
        record = await service.persist_forecast_run(
            session,
            company_id=1,
            run=run,
            start_date=dates[0],
            end_date=dates[-1],
            execution_time_ms=12.5,
        )

        assert record.id is not None
        assert record.series_id == "SKU-PERSIST-1"
        assert record.provider == "moving_average"
        assert record.horizon == 4

        # Verify points
        points = (
            (
                await session.execute(
                    select(ForecastPointRecord)
                    .where(ForecastPointRecord.run_id == record.id)
                    .order_by(ForecastPointRecord.period_index)
                )
            )
            .scalars()
            .all()
        )
        assert len(points) == 4
        assert points[0].point_forecast > 0
        assert points[0].p10 is not None
        assert points[0].p90 is not None

        # Verify metrics
        metrics = (
            (
                await session.execute(
                    select(ForecastMetricRecord).where(
                        ForecastMetricRecord.run_id == record.id
                    )
                )
            )
            .scalars()
            .all()
        )
        assert len(metrics) > 0

        # Now test decision persistence
        policy = InventoryPolicy(
            current_stock=5.0,
            lead_time_periods=2,
            review_periods=1,
            service_level=0.9,
            min_order_quantity=10.0,
            order_multiple=5.0,
        )
        recommendation = service.recommend_purchase(run, policy)
        decision = await service.persist_purchase_decision(
            session,
            company_id=1,
            run_record_id=record.id,
            series_id=run.series.series_id,
            recommendation=recommendation,
            policy=policy,
        )
        assert decision.id is not None
        assert decision.run_id == record.id
        assert decision.series_id == "SKU-PERSIST-1"
        assert decision.suggested_quantity >= 10.0
        assert decision.status in {
            "covered",
            "order_recommended",
            "insufficient_horizon",
        }

    await engine.dispose()


@pytest.mark.asyncio
async def test_create_import_operation_from_forecast() -> None:
    from app.core.company import Company
    from app.modules.forecasting.api_schemas import (
        GeneratePurchaseOperationItemPayload,
        GeneratePurchaseOperationRequest,
    )
    from app.modules.forecasting.procurement_bridge import (
        create_import_operation_from_forecast,
    )
    from app.modules.purchase.models import (
        ImportOperation,
        PurchaseItem,
        PurchaseOrder,
    )

    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: SQLModel.metadata.create_all(
                sync_conn,
                tables=[
                    Company.__table__,
                    ImportOperation.__table__,
                    PurchaseOrder.__table__,
                    PurchaseItem.__table__,
                ],
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    payload = GeneratePurchaseOperationRequest(
        decision_id=1,
        idempotency_key="test-forecast-operation-1",
        operation_name="Reposição Novoon China Q3",
        supplier_name="NINGBO RUNCHEN",
        container_type="40_hc",
        dispatch_port="Ningbo",
        dispatch_destination="Navegantes",
        exchange_rate=5.50,
        items=[
            GeneratePurchaseOperationItemPayload(
                sku="5000",
                product_name="Air Fryer 12L 127V",
                quantity=740,
                unit_cost_fob_usd=45.0,
                unit_cost_brl=247.5,
                ncm_code="8516.79.90",
            ),
            GeneratePurchaseOperationItemPayload(
                sku="5010",
                product_name="Kit Mixer 250W",
                quantity=980,
                unit_cost_fob_usd=12.0,
                unit_cost_brl=66.0,
                ncm_code="8516.79.90",
            ),
        ],
    )

    async with sessions() as session:
        session.add(
            Company(
                id=2,
                slug="novoon",
                name="Novoon",
                erp_server="localhost",
                erp_database="novoon",
                erp_user="user",
                erp_password="pw",
                schema_name="public",
                is_active=True,
            )
        )
        await session.commit()

        res = await create_import_operation_from_forecast(
            session,
            company_id=2,
            payload=payload,
        )

        assert res.operation_id is not None
        assert res.container_id is not None
        assert res.operation_name == "Reposição Novoon China Q3"
        assert res.total_items == 2
        assert res.total_quantity == 740 + 980
        assert res.total_fob_usd == (740 * 45.0) + (980 * 12.0)
        assert res.total_fob_brl == res.total_fob_usd * 5.50

        # Verify DB records
        op_db = await session.get(ImportOperation, res.operation_id)
        assert op_db is not None
        assert op_db.company_id == 2
        assert op_db.status == "planning"

        items_db = (
            (
                await session.execute(
                    select(PurchaseItem).where(
                        PurchaseItem.operation_id == res.operation_id
                    )
                )
            )
            .scalars()
            .all()
        )
        assert len(items_db) == 2
        assert {item.product_sku for item in items_db} == {"5000", "5010"}

    await engine.dispose()


@pytest.mark.asyncio
async def test_inventory_health_monitor_scan_and_alert_lifecycle() -> None:
    from app.core.company import Company
    from app.modules.finance.marketplace.models import MarketplaceSalesUpload
    from app.modules.forecasting import (
        ForecastAlertRecord,
        InventoryHealthMonitor,
    )
    from app.modules.inventory.models import Inventory, InventoryItemHistory
    from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
    from app.modules.sales.models import Sale, SaleItem

    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: SQLModel.metadata.create_all(
                sync_conn,
                tables=[
                    Company.__table__,
                    MarketplaceSalesUpload.__table__,
                    Inventory.__table__,
                    InventoryItemHistory.__table__,
                    ImportOperation.__table__,
                    PurchaseOrder.__table__,
                    PurchaseItem.__table__,
                    Sale.__table__,
                    SaleItem.__table__,
                    ForecastAlertRecord.__table__,
                ],
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with sessions() as session:
        # Setup company
        session.add(
            Company(
                id=2,
                slug="novoon",
                name="Novoon",
                erp_server="localhost",
                erp_database="novoon",
                erp_user="user",
                erp_password="pw",
                schema_name="public",
                is_active=True,
            )
        )

        # SKU 1: Imminent stockout (Stock: 10, Burn: ~15/week -> Coverage < 7 days < Lead time 84 days)
        session.add(
            Inventory(
                company_id=2,
                material_id=5000,
                sku="SKU-CRITICAL",
                product_name="Air Fryer 12L Crítica",
                quantity=10.0,
                reserved=2.0,
                cost_price=100.0,
            )
        )

        # SKU 2: Overstock excess (Stock: 1500, Burn: ~2/week -> Coverage > 700 days > 180 days)
        session.add(
            Inventory(
                company_id=2,
                material_id=5010,
                sku="SKU-OVERSTOCK",
                product_name="Mixer Overstock",
                quantity=1500.0,
                cost_price=30.0,
            )
        )

        # Create sales history to generate demand burn rate
        today = date.today()
        operation = ImportOperation(
            company_id=2,
            name="Reposição em trânsito",
            status="active",
        )
        session.add(operation)
        await session.flush()
        container = PurchaseOrder(
            company_id=2,
            operation_id=operation.id,
            name="Container em trânsito",
            supplier="Fornecedor Validado",
            status="embarcado",
        )
        session.add(container)
        await session.flush()
        session.add(
            PurchaseItem(
                company_id=2,
                operation_id=operation.id,
                order_id=container.id,
                product_name="Air Fryer 12L Crítica",
                product_sku="SKU-CRITICAL",
                product_code="SKU-CRITICAL",
                ncm_code="8516.79.90",
                quantity=5,
                unit_fob=20.0,
                products_value_brl=100.0,
            )
        )
        # High sales for SKU-CRITICAL
        for w in range(12):
            s_date = today - timedelta(days=w * 7)
            sale1 = Sale(
                company_id=2,
                erp_order_id=1000 + w,
                issue_date=s_date,
                total_value=3000.0,
                channel="Mercado Livre",
                status="faturado",
            )
            session.add(sale1)
            await session.flush()
            session.add(
                SaleItem(
                    company_id=2,
                    sale_id=sale1.id,
                    code="SKU-CRITICAL",
                    quantity=15.0,
                    price=200.0,
                )
            )

            # Low sales for SKU-OVERSTOCK
            sale2 = Sale(
                company_id=2,
                erp_order_id=2000 + w,
                issue_date=s_date,
                total_value=120.0,
                channel="Mercado Livre",
                status="faturado",
            )
            session.add(sale2)
            await session.flush()
            session.add(
                SaleItem(
                    company_id=2,
                    sale_id=sale2.id,
                    code="SKU-OVERSTOCK",
                    quantity=2.0,
                    price=60.0,
                )
            )

        await session.commit()

        # Run proactive health monitor scan
        monitor = InventoryHealthMonitor()
        summary = await monitor.scan_company_inventory(
            session,
            company_id=2,
            default_lead_time_days=84,
            horizon_weeks=12,
        )

        assert summary.total_skus_scanned == 2
        assert summary.critical_alerts == 1
        assert summary.warning_alerts == 1
        assert summary.total_revenue_at_risk > 0.0
        assert summary.total_idle_capital_at_risk > 0.0

        # Verify persisted alerts
        alerts_db = (
            (
                await session.execute(
                    select(ForecastAlertRecord).where(
                        ForecastAlertRecord.company_id == 2
                    )
                )
            )
            .scalars()
            .all()
        )
        assert len(alerts_db) == 2
        types = {a.alert_type for a in alerts_db}
        assert "imminent_stockout" in types
        assert "overstock_excess" in types

        # Test acknowledge lifecycle
        crit_alert = next(a for a in alerts_db if a.alert_type == "imminent_stockout")
        assert crit_alert.current_stock == 8.0
        assert crit_alert.inbound_stock == 5.0
        assert summary.stale_skus_count == 0
        assert crit_alert.data_confidence in {"high", "medium"}
        crit_alert.status = "acknowledged"
        crit_alert.acknowledged_by = "comprador_novoon"
        session.add(crit_alert)
        await session.commit()
        await session.refresh(crit_alert)
        assert crit_alert.status == "acknowledged"
        assert crit_alert.acknowledged_by == "comprador_novoon"

    await engine.dispose()


@pytest.mark.asyncio
async def test_inventory_health_monitor_detects_stale_snapshots() -> None:
    from app.core.company import Company
    from app.modules.finance.marketplace.models import MarketplaceSalesUpload
    from app.modules.forecasting import (
        ForecastAlertRecord,
        InventoryHealthMonitor,
    )
    from app.modules.inventory.models import Inventory, InventoryItemHistory
    from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
    from app.modules.sales.models import Sale, SaleItem

    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: SQLModel.metadata.create_all(
                sync_conn,
                tables=[
                    Company.__table__,
                    MarketplaceSalesUpload.__table__,
                    Inventory.__table__,
                    InventoryItemHistory.__table__,
                    ImportOperation.__table__,
                    PurchaseOrder.__table__,
                    PurchaseItem.__table__,
                    Sale.__table__,
                    SaleItem.__table__,
                    ForecastAlertRecord.__table__,
                ],
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with sessions() as session:
        session.add(
            Company(
                id=3,
                slug="test-stale",
                name="Test Stale Co",
                erp_server="localhost",
                erp_database="test",
                erp_user="user",
                erp_password="pw",
                schema_name="public",
                is_active=True,
            )
        )
        # Snapshot synced 72 hours ago (>48h stale threshold)
        stale_time = datetime.now() - timedelta(hours=72)
        session.add(
            Inventory(
                company_id=3,
                material_id=9001,
                sku="SKU-STALE-SNAP",
                product_name="Produto com Snapshot Antigo",
                quantity=0.0,
                cost_price=50.0,
                synced_at=stale_time,
            )
        )

        today = date.today()
        # Add past sales so demand exists and would trigger out_of_stock
        for w in range(1, 10):
            s_date = today - timedelta(days=w * 7)
            sale = Sale(
                company_id=3,
                erp_order_id=9000 + w,
                issue_date=s_date,
                total_value=500.0,
                channel="Mercado Livre",
                status="faturado",
            )
            session.add(sale)
            await session.flush()
            session.add(
                SaleItem(
                    company_id=3,
                    sale_id=sale.id,
                    code="SKU-STALE-SNAP",
                    quantity=5.0,
                    price=100.0,
                )
            )

        await session.commit()

        monitor = InventoryHealthMonitor()
        summary = await monitor.scan_company_inventory(
            session,
            company_id=3,
            default_lead_time_days=84,
            horizon_weeks=12,
        )

        assert summary.total_skus_scanned == 1
        assert summary.stale_skus_count == 1
        assert len(summary.alerts) == 1
        alert = summary.alerts[0]
        assert alert.data_confidence == "low"
        assert "[AVISO: SNAPSHOT DEFASADO" in alert.suggested_action

    await engine.dispose()
