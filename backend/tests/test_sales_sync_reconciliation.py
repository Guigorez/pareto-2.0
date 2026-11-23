"""Regression tests for sales cancellation and refund reconciliation."""

from __future__ import annotations

from datetime import date, datetime
import inspect
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import Session, create_engine, select

from app.core.scheduler import get_next_sync_time
from app.core.sync_engine import (
    _build_sales_query,
    _update_daily_summary,
    sync_sales_range,
)
from app.modules.sales.models import DailySummary, Sale
from app.modules.sales.analytics_service import AnalyticsService


def test_regular_sales_sync_reconciles_terminal_statuses_by_default() -> None:
    parameter = inspect.signature(sync_sales_range).parameters["include_cancellations"]
    assert parameter.default is True


def test_erp_query_normalizes_cancelled_refunded_and_returned_sales() -> None:
    reconciliation_query = _build_sales_query(
        "2026-08-01",
        "2026-09-02",
        include_cancellations=True,
    )
    regular_query = _build_sales_query(
        "2026-08-01",
        "2026-09-02",
        include_cancellations=False,
    )

    assert "THEN 'REFUNDED'" in reconciliation_query
    assert "THEN 'RETURNED'" in reconciliation_query
    assert "THEN 'CANCELLED'" in reconciliation_query
    assert "%REEMBOLS%" in reconciliation_query
    assert "%DEVOLV%" in reconciliation_query
    assert "%ESTORN%" in reconciliation_query
    assert "NOT IN" not in reconciliation_query
    assert "NOT IN" in regular_query


def test_raw_sales_data_excludes_terminal_statuses_for_inventory_metrics() -> None:
    engine = create_engine("sqlite:///:memory:")
    Sale.__table__.create(engine)

    with Session(engine) as session:
        session.add_all(
            [
                Sale(
                    company_id=1,
                    erp_order_id=2001,
                    issue_date=date(2026, 9, 1),
                    total_value=100.0,
                    channel="SITE",
                    status=" APPROVED ",
                    items='[{"code": "1", "quantity": 1}]',
                ),
                Sale(
                    company_id=1,
                    erp_order_id=2002,
                    issue_date=date(2026, 9, 1),
                    total_value=200.0,
                    channel="SITE",
                    status="Pedido reembolsado",
                    items='[{"code": "2", "quantity": 2}]',
                ),
                Sale(
                    company_id=1,
                    erp_order_id=2003,
                    issue_date=date(2026, 9, 1),
                    total_value=300.0,
                    channel="SITE",
                    status="ESTORNADO",
                    items='[{"code": "3", "quantity": 3}]',
                ),
            ]
        )
        session.commit()

        rows = AnalyticsService.get_raw_sales_data(
            session,
            date(2026, 9, 1),
            date(2026, 9, 1),
            company_id=1,
        )

    assert len(rows) == 1
    assert rows[0][1] == '[{"code": "1", "quantity": 1}]'
    engine.dispose()


@pytest.mark.asyncio
async def test_daily_summary_removes_revenue_when_last_sale_is_cancelled() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    active_date = date(2026, 9, 1)
    cancelled_date = date(2026, 9, 2)

    async with engine.begin() as connection:
        await connection.run_sync(Sale.__table__.create)
        await connection.run_sync(DailySummary.__table__.create)

    async with sessions() as db:
        db.add_all(
            [
                Sale(
                    company_id=1,
                    erp_order_id=1001,
                    issue_date=active_date,
                    total_value=150.0,
                    channel="SITE",
                    status="APPROVED",
                ),
                Sale(
                    company_id=1,
                    erp_order_id=1002,
                    issue_date=cancelled_date,
                    total_value=900.0,
                    channel="MARKETPLACE",
                    status="CANCELLED",
                ),
                DailySummary(
                    company_id=1,
                    summary_date=active_date,
                    total_revenue=999.0,
                    total_orders=9,
                    avg_ticket=111.0,
                ),
                DailySummary(
                    company_id=1,
                    summary_date=cancelled_date,
                    total_revenue=900.0,
                    total_orders=1,
                    avg_ticket=900.0,
                ),
            ]
        )
        await db.commit()

        await _update_daily_summary(db, active_date, cancelled_date, company_id=1)
        await db.commit()

        summaries = (
            await db.execute(
                select(DailySummary)
                .where(DailySummary.company_id == 1)
                .order_by(DailySummary.summary_date)
            )
        ).scalars().all()

        assert len(summaries) == 1
        assert summaries[0].summary_date == active_date
        assert summaries[0].total_revenue == 150.0
        assert summaries[0].total_orders == 1

    await engine.dispose()


def test_next_sync_time_uses_the_external_bahia_schedule() -> None:
    timezone = ZoneInfo("America/Bahia")

    before_morning_sync = datetime(2026, 9, 2, 7, 59, tzinfo=timezone)
    assert get_next_sync_time(before_morning_sync) == datetime(
        2026,
        9,
        2,
        8,
        0,
        tzinfo=timezone,
    )

    before_evening_sync = datetime(2026, 9, 2, 16, 30, tzinfo=timezone)
    assert get_next_sync_time(before_evening_sync) == datetime(
        2026,
        9,
        2,
        18,
        0,
        tzinfo=timezone,
    )

    after_last_sync = datetime(2026, 9, 2, 22, 0, 1, tzinfo=timezone)
    assert get_next_sync_time(after_last_sync) == datetime(
        2026,
        9,
        3,
        0,
        0,
        tzinfo=timezone,
    )

    after_midnight_sync = datetime(2026, 9, 3, 0, 0, 1, tzinfo=timezone)
    assert get_next_sync_time(after_midnight_sync) == datetime(
        2026,
        9,
        3,
        2,
        0,
        tzinfo=timezone,
    )


def test_fetch_sales_polars_forwards_company_credentials() -> None:
    from unittest.mock import patch
    import polars as pl
    from app.core.sync_engine import _fetch_sales_polars, _fetch_sales_polars_with_cancellations

    mock_creds = {"server": "erp.host", "database": "AmbarAnimoShop", "user": "sa", "password": "pw"}
    with patch("app.core.sync_engine.read_erp_polars", return_value=pl.DataFrame()) as mock_read:
        _fetch_sales_polars(date(2026, 1, 1), date(2026, 1, 2), creds=mock_creds)
        assert mock_read.call_count == 1
        _, kwargs = mock_read.call_args
        assert kwargs["creds"] == mock_creds

    with patch("app.core.sync_engine.read_erp_polars", return_value=pl.DataFrame()) as mock_read:
        _fetch_sales_polars_with_cancellations(date(2026, 1, 1), date(2026, 1, 2), creds=mock_creds)
        assert mock_read.call_count == 1
        _, kwargs = mock_read.call_args
        assert kwargs["creds"] == mock_creds


def test_fetch_inventory_polars_forwards_company_credentials() -> None:
    from unittest.mock import patch
    import polars as pl
    from app.core.sync_engine import _fetch_inventory_polars

    mock_creds = {"server": "erp.host", "database": "AmbarNovoOn", "user": "sa", "password": "pw"}
    with patch("app.core.sync_engine.read_erp_polars", return_value=pl.DataFrame()) as mock_read:
        _fetch_inventory_polars(creds=mock_creds)
        assert mock_read.call_count == 1
        _, kwargs = mock_read.call_args
        assert kwargs["creds"] == mock_creds



def test_sales_query_total_value_matches_bi_total_pedido() -> None:
    from app.core.sync_engine import _build_sales_query

    query = _build_sales_query('2026-11-01', '2026-11-11', include_cancellations=True)

    assert 'ELSE COALESCE(p.TOTAL_PEDIDO, totals.total_value, 0)' in query
    assert 'END as total_value' in query
    assert 'ELSE COALESCE(p.VLRFRETE, 0)' in query
    assert 'END as freight_value' in query


@pytest.mark.asyncio
async def test_bulk_upsert_writes_empty_json_and_downstream_services_read_sale_items() -> None:
    import polars as pl
    from app.core.sync_engine import _bulk_upsert_sales
    from app.modules.finance.marketplace.models import MarketplaceSalesUpload
    from app.modules.inventory.models import Inventory, ProductProfile
    from app.modules.sales.models import SaleItem
    from app.modules.sales.services import SalesAnalyticsService

    async_engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with async_engine.begin() as conn:
        await conn.run_sync(ProductProfile.__table__.create)
        await conn.run_sync(Inventory.__table__.create)
        await conn.run_sync(MarketplaceSalesUpload.__table__.create)
        await conn.run_sync(Sale.__table__.create)
        await conn.run_sync(SaleItem.__table__.create)

    df = pl.DataFrame([
        {
            "erp_order_id": 9001,
            "issue_date": "2026-10-15",
            "order_hour": 14,
            "channel": "SITE",
            "status": "APPROVED",
            "total_value": 300.0,
            "total_cost": 120.0,
            "items_count": 2,
            "items": '[{"code": "SKU-100", "name": "Produto Teste", "quantity": 2, "price": 150.0, "cost": 60.0}]',
            "uf": "SP",
            "city": "Sao Paulo",
            "gender": None,
            "freight_value": 15.0,
            "difal_amount": 0.0,
            "marketplace_order_id": None,
        },
        {
            "erp_order_id": 9002,
            "issue_date": "2026-10-16",
            "order_hour": 10,
            "channel": "Mercado Livre",
            "status": "APPROVED",
            "total_value": 200.0,
            "total_cost": 80.0,
            "items_count": 1,
            "items": '[{"code": "SKU-200", "name": "Outro Item", "quantity": 1, "price": 200.0, "cost": 80.0}]',
            "uf": "RJ",
            "city": "Rio de Janeiro",
            "gender": None,
            "freight_value": 0.0,
            "difal_amount": 0.0,
            "marketplace_order_id": "MLB-9002",
        },
    ])

    session_factory = async_sessionmaker(async_engine, expire_on_commit=False)
    async with session_factory() as async_session:
        upserted = await _bulk_upsert_sales(async_session, df, company_id=1)
        await async_session.commit()
    assert upserted == 2

    def _verify_sync(sync_conn) -> None:
        with Session(sync_conn) as session:
            sales = session.exec(select(Sale).where(Sale.company_id == 1).order_by(Sale.erp_order_id)).all()
            assert len(sales) == 2
            assert all(s.items == "[]" for s in sales)

            item_rows = session.exec(select(SaleItem).where(SaleItem.company_id == 1)).all()
            assert len(item_rows) == 2

            # AnalyticsService.get_raw_sales_data resolves normalized items dynamically
            raw_rows = AnalyticsService.get_raw_sales_data(
                session,
                date(2026, 10, 1),
                date(2026, 10, 31),
                company_id=1,
            )
            assert len(raw_rows) == 2
            assert any("SKU-100" in str(r[1]) for r in raw_rows)

            # _get_sale_items_map + _resolve_sale_items resolves items accurately even with Sale.items == "[]"
            sale_items_map = AnalyticsService._get_sale_items_map(session, [s.id for s in sales if s.id], 1)
            resolved_first = AnalyticsService._resolve_sale_items(sales[0], sale_items_map)
            assert len(resolved_first) == 1
            assert resolved_first[0]["code"] == "SKU-100"
            assert resolved_first[0]["cost"] == 60.0

            # SalesAnalyticsService.calculate_sale_costs computes fallback cost when total_cost <= 0
            sales[0].total_cost = 0.0
            calc_cost = SalesAnalyticsService.calculate_sale_costs(
                [sales[0]],
                inventory_costs={"SKU-100": 55.0},
                sale_items_map=sale_items_map,
            )
            assert calc_cost[id(sales[0])] == 110.0

    async with async_engine.connect() as conn:
        await conn.run_sync(_verify_sync)

    await async_engine.dispose()

