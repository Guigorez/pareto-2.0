"""
Unit tests for Sales DashboardService
====================================
Tests fast-path DailySummary calculation, fallback to Sale table,
multi-period comparisons, and TTLCache integration.
"""

from datetime import date, datetime, timedelta
import pytest
from sqlmodel import SQLModel, Session, create_engine
from sqlalchemy.pool import StaticPool

from app.core.cache import TTLCache
from app.modules.sales.dashboard_service import DashboardService, _dashboard_cache
from app.modules.sales.models import DailySummary, Sale
from app.modules.sales.schemas import DashboardResponse


@pytest.fixture
def test_db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    from app.modules.config.models import AppConfig
    from app.core.database import register_sqlmodel_metadata
    register_sqlmodel_metadata()
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


def test_resolve_previous_range():
    # 7 days range: 2026-03-01 to 2026-03-07
    s = date(2026, 3, 1)
    e = date(2026, 3, 7)
    ps, pe = DashboardService._resolve_previous_range(s, e)
    assert pe == date(2026, 2, 28)
    assert ps == date(2026, 2, 22)
    assert (pe - ps).days + 1 == 7

    # Explicit previous range provided
    custom_ps = date(2025, 3, 1)
    custom_pe = date(2025, 3, 7)
    ps2, pe2 = DashboardService._resolve_previous_range(s, e, custom_ps, custom_pe)
    assert ps2 == custom_ps
    assert pe2 == custom_pe


def test_resolve_current_month_range():
    ref = date(2026, 3, 15)
    ms, me = DashboardService._resolve_current_month_range(ref)
    assert ms == date(2026, 3, 1)
    assert me == date(2026, 3, 15)


def test_calculate_from_daily_summary(test_db: Session):
    import json
    company_id = 1
    # Populate DailySummary for 2 days
    test_db.add(DailySummary(
        company_id=company_id,
        summary_date=date(2026, 3, 1),
        total_revenue=1000.0,
        total_orders=10,
        total_items=25,
        total_cmv=400.0,
        total_difal=20.0,
        channel_breakdown=json.dumps({
            "MERCADO LIVRE": {"revenue": 600.0, "volume": 6},
            "SHOPEE": {"revenue": 400.0, "volume": 4},
        }),
    ))
    test_db.add(DailySummary(
        company_id=company_id,
        summary_date=date(2026, 3, 2),
        total_revenue=2000.0,
        total_orders=20,
        total_items=50,
        total_cmv=800.0,
        total_difal=40.0,
        channel_breakdown=json.dumps({
            "MERCADO LIVRE": {"revenue": 1200.0, "volume": 12},
            "SHOPEE": {"revenue": 800.0, "volume": 8},
        }),
    ))
    test_db.commit()

    res = DashboardService._calculate_from_daily_summary(
        test_db, company_id, date(2026, 3, 1), date(2026, 3, 2)
    )
    assert res is not None
    kpis, kpi_series, channels = res

    assert kpis.total_revenue == 3000.0
    assert kpis.total_orders == 30
    assert kpis.total_items == 75
    assert kpis.average_ticket == 100.0
    assert kpis.average_cost == 40.0
    # Gross profit = 3000 - 1200 = 1800, margin = 1800/3000 * 100 = 60.0%
    assert kpis.gross_margin_percent == 60.0
    # Net profit = 1800 (DIFAL disregarded), net margin = 60.0%
    assert kpis.net_profit == 1800.0
    assert kpis.net_margin_percent == 60.0

    # Series
    assert len(kpi_series.total_revenue) == 2
    assert kpi_series.total_revenue[0].value == 1000.0
    assert kpi_series.total_revenue[1].value == 2000.0

    # Channels
    assert len(channels) == 2
    ch_names = [c.channel_name for c in channels]
    assert "MERCADO LIVRE" in ch_names
    assert "SHOPEE" in ch_names
    ml = next(c for c in channels if c.channel_name == "MERCADO LIVRE")
    assert ml.revenue == 1800.0
    assert ml.share_percent == 60.0


def test_dashboard_service_with_comparison(test_db: Session):
    company_id = 2
    _dashboard_cache.clear()

    # Add summary for current period: 2026-03-08 to 2026-03-10
    test_db.add(DailySummary(
        company_id=company_id,
        summary_date=date(2026, 3, 8),
        total_revenue=500.0,
        total_orders=5,
        total_items=10,
        total_cmv=200.0,
        total_difal=10.0,
    ))
    test_db.add(DailySummary(
        company_id=company_id,
        summary_date=date(2026, 3, 9),
        total_revenue=500.0,
        total_orders=5,
        total_items=10,
        total_cmv=200.0,
        total_difal=10.0,
    ))

    # Add summary for previous period: 2026-03-06 to 2026-03-07
    test_db.add(DailySummary(
        company_id=company_id,
        summary_date=date(2026, 3, 6),
        total_revenue=300.0,
        total_orders=3,
        total_items=6,
        total_cmv=100.0,
        total_difal=5.0,
    ))
    test_db.add(DailySummary(
        company_id=company_id,
        summary_date=date(2026, 3, 7),
        total_revenue=300.0,
        total_orders=3,
        total_items=6,
        total_cmv=100.0,
        total_difal=5.0,
    ))
    test_db.commit()

    # The dashboard reconciles summaries against canonical sales in both periods.
    for day, orders, revenue in [(6, 3, 300.0), (7, 3, 300.0), (8, 5, 500.0), (9, 5, 500.0)]:
        for index in range(orders):
            test_db.add(Sale(
                company_id=company_id, erp_order_id=day * 100 + index,
                issue_date=date(2026, 3, day), total_value=revenue / orders,
                channel="SHOPEE", status="COMPLETED", items_count=2,
            ))
    test_db.commit()

    # Call get_dashboard with include_products=False and include_previous=True
    resp = DashboardService.get_dashboard(
        session=test_db,
        company_id=company_id,
        start_date=date(2026, 3, 8),
        end_date=date(2026, 3, 9),
        include_products=False,
        include_previous=True,
        include_month=False,
    )

    assert isinstance(resp, DashboardResponse)
    assert resp.kpis.total_revenue == 1000.0
    assert resp.kpis.total_orders == 10
    assert resp.cached is False

    # Check comparative previous period
    assert resp.previous is not None
    assert resp.previous.kpis.total_revenue == 600.0
    assert resp.previous.kpis.total_orders == 6

    # Test cache hit
    cached_resp = DashboardService.get_dashboard(
        session=test_db,
        company_id=company_id,
        start_date=date(2026, 3, 8),
        end_date=date(2026, 3, 9),
        include_products=False,
        include_previous=True,
        include_month=False,
    )
    assert cached_resp.cached is True
    assert cached_resp.kpis.total_revenue == 1000.0
