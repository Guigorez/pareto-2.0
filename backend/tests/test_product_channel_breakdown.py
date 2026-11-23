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
from datetime import date
import pytest
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, create_engine, select

from app.modules.config.models import AppConfig
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem, Sale, SaleItem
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


@pytest.mark.parametrize("use_json", [False, True])
@pytest.mark.parametrize("channel", [None, "SHOPEE"])
def test_channel_revenue_and_margin_match_product_including_order_freight(
    sales_db, use_json, channel
):
    """Buyer freight is already in the ERP order total; allocate it once per item."""
    first = sales_db.get(Sale, 1)
    first.total_value = 220.0
    first.freight_value = 20.0
    first.real_freight = 8.0  # Outbound shipping cost is a separate deduction.
    second = sales_db.get(Sale, 2)
    second.total_value = 270.0
    second.freight_value = 30.0
    sales_db.add(Inventory(company_id=1, material_id=102, sku="SKU-BETA", product_name="Beta", cost_price=25.0))
    sales_db.add(SaleItem(company_id=1, sale_id=1, code="SKU-BETA", name="Beta", quantity=1, price=80.0, cost=25.0))
    sales_db.commit()

    if use_json:
        for sale in sales_db.exec(select(Sale)).all():
            rows = sales_db.exec(select(SaleItem).where(SaleItem.sale_id == sale.id)).all()
            sale.items = json.dumps([
                {"code": row.code, "name": row.name or "Alpha", "quantity": row.quantity,
                 "price": row.price, "total": row.price * row.quantity, "cost": row.cost}
                for row in rows
            ])
            for row in rows:
                sales_db.delete(row)
        sales_db.commit()

    AnalyticsService.clear_cache()
    try:
        args = dict(session=sales_db, company_id=1, start_date=date(2026, 11, 1), end_date=date(2026, 11, 10), channel=channel)
        products, total_revenue, _, _ = AnalyticsService.get_top_products_v2(**args)
        alpha = next(p for p in products if p.product_sku == "101")
        breakdown = AnalyticsService.get_product_channel_breakdown(sku="SKU-ALPHA", **args)
        expected_revenue = 132.0 if channel else 552.0
        assert sum(c["total_revenue"] for c in breakdown) == pytest.approx(expected_revenue)
        assert alpha.total_revenue == pytest.approx(expected_revenue)
        assert total_revenue == pytest.approx(220.0 if channel else 640.0)
        weighted_margin = sum(c["margin_amount"] for c in breakdown) / expected_revenue * 100
        assert alpha.margin_percent == pytest.approx(weighted_margin, abs=0.06)
        beta = AnalyticsService.get_product_channel_breakdown(sku="SKU-BETA", **args)
        assert sum(c["total_revenue"] for c in beta) == pytest.approx(88.0)
    finally:
        AnalyticsService.clear_cache()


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


def test_product_channel_breakdown_handles_sku_in_multiple_ads_groups(sales_db):
    global_group = AdsProductGroup(
        id=10,
        company_id=1,
        code="ALPHA_GLOBAL",
        name="Alpha Voltage Group",
        channel="GLOBAL",
        status="active",
    )
    campaign_group = AdsProductGroup(
        id=20,
        company_id=1,
        code="CAMP-GMV Max da Loja",
        name="GMV Max da Loja",
        channel="SHOPEE",
        status="active",
    )
    sales_db.add_all([global_group, campaign_group])
    sales_db.flush()
    sales_db.add_all([
        AdsProductGroupItem(company_id=1, group_id=10, product_sku="SKU-ALPHA", is_primary=True),
        AdsProductGroupItem(company_id=1, group_id=10, product_sku="SKU-ALPHA-220", is_primary=False),
        AdsProductGroupItem(company_id=1, group_id=20, product_sku="SKU-ALPHA", is_primary=False),
    ])
    sales_db.commit()

    breakdown = AnalyticsService.get_product_channel_breakdown(
        session=sales_db,
        sku="101",
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 30),
        company_id=1,
    )
    assert len(breakdown) == 3
    by_ch = {row["channel"]: row for row in breakdown}
    assert by_ch["SHOPEE"]["total_revenue"] == 120.0
    assert by_ch["MERCADO LIVRE"]["total_revenue"] == 240.0
    assert by_ch["MAGALU"]["total_revenue"] == 150.0
