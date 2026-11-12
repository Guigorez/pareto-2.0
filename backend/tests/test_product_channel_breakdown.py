"""
Unit and integration tests for Product Channel Breakdown and State Performance
=============================================================================
Tests:
- Channel filtering (single channel, comma-separated string, list of channels)
- Channel normalization (case-insensitivity, ' ANIMO SHOP' stripping)
- Neutral filters ('Todos', 'ALL', empty string)
- State performance aggregation with integral base (non-truncated denominator)
"""

import json
from datetime import date, datetime
from typing import List
import pytest
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from app.modules.config.models import AppConfig
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem, Sale, SaleItem
from app.modules.sales.schemas import DashboardResponse, StatePerformance
from app.modules.sales.services import SalesAnalyticsService


@pytest.fixture
def sales_db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    # Create required tables in dependency order
    AppConfig.__table__.create(engine)
    Inventory.__table__.create(engine)
    ProductProfile.__table__.create(engine)
    MarketplaceSalesUpload.__table__.create(engine)
    AdsProductGroup.__table__.create(engine)
    AdsProductGroupItem.__table__.create(engine)
    AdSpend.__table__.create(engine)
    Sale.__table__.create(engine)
    SaleItem.__table__.create(engine)

    with Session(engine) as session:
        # Prepopulate AppConfig
        session.add(AppConfig(company_id=1, key="tax_percent", value="4.0"))
        session.add(AppConfig(company_id=1, key="freight_percent", value="5.0"))
        session.add(AppConfig(company_id=1, key="marketplace_shopee_commission", value="20.0"))
        session.add(AppConfig(company_id=1, key="marketplace_mercadolivre_commission", value="16.0"))
        session.add(AppConfig(company_id=1, key="marketplace_magalu_commission", value="13.0"))

        # Prepopulate Inventory & ProductProfile
        session.add(Inventory(company_id=1, material_id=101, product_name="Product Alpha", sku="SKU-ALPHA", cost_price=50.0))
        session.add(ProductProfile(company_id=1, product_sku="SKU-ALPHA", tax_credit=2.5))

        # Prepopulate Sales across 3 channels
        # Sale 1: Shopee
        s1 = Sale(
            id=1,
            company_id=1,
            erp_order_id=1001,
            issue_date=date(2026, 11, 1),
            channel="SHOPEE ANIMO SHOP",
            status="aprovado",
            total_value=120.0,
            items_count=1,
            uf="SP",
            city="Sao Paulo",
        )
        session.add(s1)
        session.add(SaleItem(company_id=1, sale_id=1, code="SKU-ALPHA", quantity=1, price=120.0, cost=50.0))

        # Sale 2: Mercado Livre
        s2 = Sale(
            id=2,
            company_id=1,
            erp_order_id=1002,
            issue_date=date(2026, 11, 2),
            channel="MERCADO LIVRE",
            status="aprovado",
            total_value=240.0,
            items_count=2,
            uf="RJ",
            city="Rio de Janeiro",
        )
        session.add(s2)
        session.add(SaleItem(company_id=1, sale_id=2, code="SKU-ALPHA", quantity=2, price=120.0, cost=50.0))

        # Sale 3: Magalu
        s3 = Sale(
            id=3,
            company_id=1,
            erp_order_id=1003,
            issue_date=date(2026, 11, 3),
            channel="MAGALU",
            status="aprovado",
            total_value=150.0,
            items_count=1,
            uf="MG",
            city="Belo Horizonte",
        )
        session.add(s3)
        session.add(SaleItem(company_id=1, sale_id=3, code="SKU-ALPHA", quantity=1, price=150.0, cost=50.0))

        # Sale 4: Cancelled sale (should be excluded)
        s4 = Sale(
            id=4,
            company_id=1,
            erp_order_id=1004,
            issue_date=date(2026, 11, 4),
            channel="SHOPEE",
            status="cancelado",
            total_value=500.0,
            items_count=5,
            uf="PR",
            city="Curitiba",
        )
        session.add(s4)
        session.add(SaleItem(company_id=1, sale_id=4, code="SKU-ALPHA", quantity=5, price=100.0, cost=50.0))

        session.commit()
        yield session


def test_channel_breakdown_no_filter_returns_all_active_channels(sales_db):
    results = AnalyticsService.get_product_channel_breakdown(
        session=sales_db,
        sku="SKU-ALPHA",
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 10),
        company_id=1,
    )
    # Cancelled sale is excluded, 3 channels remain
    channels = {r["channel"] for r in results}
    assert channels == {"SHOPEE", "MERCADO LIVRE", "MAGALU"}
    assert len(results) == 3


def test_channel_breakdown_filter_single_channel(sales_db):
    results = AnalyticsService.get_product_channel_breakdown(
        session=sales_db,
        sku="SKU-ALPHA",
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 10),
        company_id=1,
        channel="SHOPEE",
    )
    assert len(results) == 1
    assert results[0]["channel"] == "SHOPEE"
    assert results[0]["total_revenue"] == 120.0
    assert results[0]["items_sold"] == 1


def test_channel_breakdown_filter_multiple_channels_string(sales_db):
    results = AnalyticsService.get_product_channel_breakdown(
        session=sales_db,
        sku="SKU-ALPHA",
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 10),
        company_id=1,
        channels="SHOPEE,MERCADO LIVRE",
    )
    channels = {r["channel"] for r in results}
    assert channels == {"SHOPEE", "MERCADO LIVRE"}
    assert "MAGALU" not in channels


def test_channel_breakdown_filter_multiple_channels_list(sales_db):
    results = AnalyticsService.get_product_channel_breakdown(
        session=sales_db,
        sku="SKU-ALPHA",
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 10),
        company_id=1,
        channels=["shopee", "magalu"],
    )
    channels = {r["channel"] for r in results}
    assert channels == {"SHOPEE", "MAGALU"}
    assert "MERCADO LIVRE" not in channels


def test_channel_breakdown_filter_todos_returns_all_channels(sales_db):
    # 'Todos' or 'Todos os canais' should act as neutral filter
    results = AnalyticsService.get_product_channel_breakdown(
        session=sales_db,
        sku="SKU-ALPHA",
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 10),
        company_id=1,
        channel="Todos",
    )
    channels = {r["channel"] for r in results}
    assert channels == {"SHOPEE", "MERCADO LIVRE", "MAGALU"}


def test_state_performance_integral_base_calculation(sales_db):
    sales = sales_db.query(Sale).filter(Sale.status != "cancelado").all()
    metrics = SalesAnalyticsService.get_dashboard_metrics(
        sales_data=sales,
        top_products_data=[],
    )
    # Total revenue = 120 + 240 + 150 = 510.0
    assert metrics.kpis.total_revenue == 510.0
    assert len(metrics.state_performance) == 3

    # States sorted by revenue descending: RJ (240), MG (150), SP (120)
    sp_states = {s.uf: s for s in metrics.state_performance}
    assert "RJ" in sp_states
    assert "MG" in sp_states
    assert "SP" in sp_states

    rj = sp_states["RJ"]
    assert rj.total_revenue == 240.0
    assert rj.orders_count == 1
    # Share: 240 / 510 * 100 = 47.06% (integral base, not truncated to top 10 sum)
    assert rj.share_percent == round((240.0 / 510.0) * 100, 2)

    # City performance includes uf
    cities = {c.city_name: c for c in metrics.city_performance}
    assert any("SP" in (c.uf or "") for c in metrics.city_performance if c.uf)


def test_dashboard_channel_parser_neutralizes_all_and_todos(sales_db):
    from app.modules.sales.dashboard_service import DashboardService

    # 1. Test parsing directly
    assert DashboardService._parse_channels_param(channel="Todos") == []
    assert DashboardService._parse_channels_param(channel="All") == []
    assert DashboardService._parse_channels_param(channel="todos os canais") == []
    assert DashboardService._parse_channels_param(channels=["Todos", "Mercado Livre"]) == ["Mercado Livre"]
    assert DashboardService._parse_channels_param(channel="Todos, Shopee") == ["Shopee"]

    # 2. Test filtering sales with 'Todos' returns full list without filtering out
    sales = sales_db.query(Sale).filter(Sale.status != "cancelado").all()
    filtered = DashboardService._filter_sales_by_channel(sales, "Todos")
    assert len(filtered) == len(sales)

    # 3. Test filtering sales with actual channel
    filtered_ml = DashboardService._filter_sales_by_channel(sales, "Mercado Livre")
    assert len(filtered_ml) == 1
    assert "MERCADO LIVRE" in filtered_ml[0].channel.upper()
