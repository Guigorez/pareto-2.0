"""Regression coverage for reported ACOS and the 127V/220V product scope."""

import json
from datetime import date, timedelta

import pytest
from sqlmodel import Session, create_engine, select

from app.modules.finance.marketplace.models import MarketplaceSalesUpload  # noqa: F401
from app.modules.inventory.models import Inventory
from app.modules.sales.ads_service import AdsService
from app.modules.sales.ads_upload_service import AdsUploadService
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.schemas import AdSpendCreate
from app.modules.sales.models import (
    AdSpend, AdsPlan, AdsProductGroup, AdsProductGroupItem, Sale, SaleItem,
)


MONDAY = date(2026, 11, 9)


@pytest.fixture
def session(monkeypatch):
    engine = create_engine("sqlite:///:memory:")
    for model in (Sale, SaleItem, AdsProductGroup, AdsProductGroupItem, AdSpend, AdsPlan, Inventory):
        model.__table__.create(engine)
    monkeypatch.setattr(GoalsService, "get_goal_by_period", lambda *args, **kwargs: None)
    monkeypatch.setattr(AnalyticsService, "_get_financial_configs", lambda *args: {})
    monkeypatch.setattr(AnalyticsService, "_get_inventory_costs", lambda *args: {})
    with Session(engine) as db:
        yield db
    engine.dispose()


def sale(order, sku, revenue, *, quantity=1, status="APPROVED", channel="SHOPEE", company=1, day=MONDAY):
    return Sale(
        company_id=company, erp_order_id=order, issue_date=day,
        total_value=revenue, channel=channel, status=status, items_count=quantity,
        items=json.dumps([{"code": sku, "name": sku, "quantity": quantity,
                           "price": revenue / quantity, "total": revenue}]),
    )


def ad(
    sku,
    *,
    spent=100,
    revenue=800,
    orders_with_ads=2,
    group=None,
    category="DIARIO",
    channel="SHOPEE",
    day=MONDAY,
):
    return AdSpend(
        company_id=1, product_sku=sku, channel=channel, marketplace=channel,
        spend_date=day, spent=spent, revenue=revenue, orders_with_ads=orders_with_ads,
        items_sold=2, ads_group_id=group, ads_category=category,
    )


def variants(db):
    db.add_all([
        AdsProductGroup(id=1, company_id=1, code="AIR_FRYER", name="Air Fryer", channel="SHOPEE"),
        AdsProductGroup(id=2, company_id=1, code="CAMP-GMV", name="GMV Max", channel="SHOPEE"),
        AdsProductGroupItem(company_id=1, group_id=1, product_sku="127V", is_primary=True),
        AdsProductGroupItem(company_id=1, group_id=1, product_sku="220V"),
        # A campaign contains other products too; it is not a voltage group.
        AdsProductGroupItem(company_id=1, group_id=2, product_sku="127V"),
        AdsProductGroupItem(company_id=1, group_id=2, product_sku="220V"),
        AdsProductGroupItem(company_id=1, group_id=2, product_sku="MIXER"),
    ])


def test_grid_and_dashboard_acos_anchor_revenue_in_erp_orders(session):
    # Even if Shopee GMV reports R$ 1.800 (e.g. cross-sell orders), ACOS anchors on ERP valid orders
    # so Receita Ads <= ERP revenue and TACOS <= ACOS is guaranteed, while raw AdSpend.revenue is kept.
    session.add_all([
        sale(1, "A", 600, quantity=6),
        sale(2, "A", 400, quantity=4),
        ad("A", spent=100, revenue=1800, orders_with_ads=1),
    ])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    dashboard = AdsService.get_dashboard(session, 1, MONDAY, MONDAY)
    assert row.days[0].revenue == row.weekly_revenue == 500.0
    assert row.days[0].acos == row.weekly_acos == dashboard.acos == 20.0
    assert row.days[0].tacos == row.weekly_tacos == dashboard.tacos == 10.0
    assert row.weekly_tacos <= row.weekly_acos
    assert row.days[0].sources[0].revenue == 1800.0
    assert row.days[0].total_sales_revenue == row.weekly_total_sales_revenue == 1000


@pytest.mark.parametrize("category,group", [("DIARIO", 1), ("CAMPANHA", 2)])
def test_both_voltages_are_one_product_and_revenue_is_counted_once(session, category, group):
    variants(session)
    session.add_all([
        sale(1, "127V", 1000), sale(2, "220V", 1000),
        ad("127V", group=group, category=category),
        ad("220V", group=group, category=category),
        ad("MIXER", group=2, category="CAMPANHA", spent=50, revenue=200),
        sale(3, "MIXER", 500),
    ])
    session.commit()
    rows = AdsService.get_weekly_grid(session, 1, MONDAY)
    product_rows = [r for r in rows if "127V" in r.member_skus]
    assert len(product_rows) == 1
    row = product_rows[0]
    assert set(row.member_skus) == {"127V", "220V"}
    assert row.product_sku == "127V"
    assert row.weekly_spent == 200
    assert row.weekly_revenue == 2000.0
    assert row.weekly_total_sales_revenue == 2000
    assert row.weekly_acos == 10.0
    assert row.weekly_tacos == 10.0
    assert {s.product_sku for s in row.days[0].sources} == {"127V", "220V"}
    filtered = AdsService.get_weekly_grid(session, 1, MONDAY, product_sku="220V")
    assert len(filtered) == 1
    assert filtered[0].weekly_spent == 200


def test_one_advertised_voltage_includes_sales_of_both_voltages(session):
    variants(session)
    session.add_all([
        ad("127V", group=2, category="CAMPANHA"),
        sale(1, "127V", 400), sale(2, "220V", 600),
    ])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    assert set(row.member_skus) == {"127V", "220V"}
    assert row.weekly_total_sales_revenue == 1000
    assert row.weekly_tacos == 10


def test_cancelled_sales_and_other_tenants_or_channels_do_not_change_product_tacos(session):
    session.add_all([
        ad("A"), sale(1, "A", 1000), sale(2, "A", 1000, status="CANCELLED"),
        sale(3, "A", 500, status="REFUNDED"), sale(4, "A", 9000, company=2),
        sale(5, "A", 4000, channel="AMAZON"),
    ])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    assert row.weekly_tacos == 10
    assert row.total_orders == 1
    assert row.weekly_total_sales_revenue == 1000
    dashboard = AdsService.get_dashboard(session, 1, MONDAY, MONDAY)
    assert dashboard.total_sales_revenue == 5000  # whole operation, valid sales only


def test_zero_ads_orders_yields_zero_ads_revenue_and_hides_acos(session):
    session.add_all([ad("A", revenue=800, orders_with_ads=0), sale(1, "A", 1000)])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    assert row.weekly_revenue == 0.0
    assert row.weekly_acos is None
    assert row.days[0].acos is None
    assert row.weekly_tacos == 10


def test_zero_reported_sheet_revenue_still_estimates_from_erp_when_orders_with_ads_present(session):
    session.add_all([ad("A", revenue=0, orders_with_ads=1), sale(1, "A", 1000)])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    assert row.weekly_revenue == 1000.0
    assert row.days[0].acos == row.weekly_acos == 10.0
    assert row.weekly_tacos == 10.0


def test_shift_between_ad_day_and_invoice_day_reconciles_weekly_spillover(session):
    session.add_all([
        ad("A", revenue=800, orders_with_ads=1),
        sale(1, "A", 1000, day=MONDAY + timedelta(days=1)),
    ])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    dashboard = AdsService.get_dashboard(session, 1, MONDAY, MONDAY + timedelta(days=1))
    assert row.days[0].revenue == 0.0
    assert row.days[0].acos is None
    assert row.days[0].tacos is None
    assert row.weekly_revenue == 1000.0
    assert row.weekly_acos == dashboard.acos == 10.0
    assert row.weekly_tacos == dashboard.tacos == 10.0


def test_voltage_order_with_two_skus_is_one_order(session):
    variants(session)
    order = sale(1, "127V", 1000)
    order.items = json.dumps([
        {"code": "127V", "quantity": 1, "price": 400, "total": 400},
        {"code": "220V", "quantity": 1, "price": 600, "total": 600},
    ])
    order.items_count = 2
    session.add_all([ad("127V", group=1), order])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    assert row.total_orders == 1
    assert row.total_items == 2
    assert row.weekly_total_sales_revenue == 1000


def test_delete_product_in_shared_campaign_preserves_other_products(session):
    variants(session)
    session.add_all([
        ad("127V", group=2, category="CAMPANHA"),
        ad("220V", group=2, category="CAMPANHA"),
        ad("MIXER", group=2, category="CAMPANHA"),
    ])
    session.commit()
    count = AdsService.delete_weekly(session, 1, "127V", "SHOPEE", MONDAY, ads_group_id=2)
    assert count == 2
    remaining = session.execute(select(AdSpend)).scalars().all()
    assert [r.product_sku for r in remaining] == ["MIXER"]


def test_import_rejects_ambiguous_order_statuses_instead_of_using_column_order():
    for pairs in [
        [("Placed GMV", "1000"), ("Paid GMV", "600")],
        [("Paid GMV", "600"), ("Placed GMV", "1000")],
    ]:
        with pytest.raises(ValueError, match="realizados|pagos|confirmados"):
            AdsUploadService._parse_row_metrics(dict([("Despesas", "100"), *pairs]))


def test_import_preserves_zero_direct_revenue_in_both_column_orders():
    for pairs in [
        [("Receita Direta", "0"), ("Receita", "1000")],
        [("Receita", "1000"), ("Receita Direta", "0")],
    ]:
        assert AdsUploadService._parse_row_metrics(dict(pairs))["revenue"] == 0


@pytest.mark.parametrize("category,group", [("DIARIO", 1), ("CAMPANHA", 2)])
def test_edit_one_voltage_preserves_the_other_source_and_group_totals(session, monkeypatch, category, group):
    variants(session)
    monkeypatch.setattr(AdsService, "apply_ads_to_sales", lambda *args, **kwargs: 0)
    for sku in ("127V", "220V"):
        AdsService.upsert_batch(session, 1, [AdSpendCreate(
            product_sku=sku, channel="SHOPEE", spend_date=MONDAY,
            ads_group_id=group, ads_category=category, spent=100, revenue=800,
        )])
    AdsService.upsert_batch(session, 1, [AdSpendCreate(
        product_sku="220V", channel="SHOPEE", spend_date=MONDAY,
        ads_group_id=group, ads_category=category, spent=50,
    )])
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    assert row.weekly_spent == 150
    # Raw uploaded revenues stay preserved per voltage source, while calculated revenue is ERP-anchored
    assert row.weekly_revenue == 0.0
    assert sum(s.revenue for s in row.days[0].sources) == 1600
    assert {s.product_sku: s.spent for s in row.days[0].sources} == {"127V": 100, "220V": 50}


def test_grid_matches_erp_marketplace_aliases(session):
    session.add_all([ad("A", channel="ML"), sale(1, "A", 1000, channel="MERCADO LIVRE ANIMO SHOP")])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    assert row.weekly_tacos == 10
    assert row.weekly_total_sales_revenue == 1000


def test_deleting_a_daily_voltage_group_without_primary_removes_both_sources(session):
    variants(session)
    primary = session.execute(select(AdsProductGroupItem).where(
        AdsProductGroupItem.group_id == 1, AdsProductGroupItem.product_sku == "127V",
    )).scalar_one()
    primary.is_primary = False
    session.add_all([ad("127V", group=1), ad("220V", group=1)])
    session.commit()
    assert AdsService.delete_weekly(session, 1, "127V", "SHOPEE", MONDAY, ads_group_id=1) == 2


def test_grid_and_dashboard_acos_discount_erp_cancellations_proportionally(session):
    # Stale Shopee Ads sheet recorded 5 orders (R$ 500 GMV, R$ 50 spent -> 10% ACOS),
    # while ERP now has 4 valid orders (R$ 400) and 1 cancelled order (R$ 100).
    session.add_all([
        ad("A", spent=50, revenue=500, orders_with_ads=5),
        sale(1, "A", 100),
        sale(2, "A", 100),
        sale(3, "A", 100),
        sale(4, "A", 100),
        sale(5, "A", 100, status="CANCELLED"),
    ])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    dashboard = AdsService.get_dashboard(session, 1, MONDAY, MONDAY)
    assert row.days[0].revenue == 400.0
    assert row.weekly_revenue == 400.0
    assert row.days[0].acos == row.weekly_acos == dashboard.acos == 12.5
    assert row.days[0].tacos == row.weekly_tacos == 12.5


def test_acos_cancellation_retention_falls_back_to_order_ratio_when_cancelled_total_is_zero(session):
    session.add_all([
        ad("A", spent=50, revenue=500, orders_with_ads=5),
        sale(1, "A", 100),
        sale(2, "A", 100),
        sale(3, "A", 100),
        sale(4, "A", 100),
        Sale(
            company_id=1, erp_order_id=5, issue_date=MONDAY,
            total_value=0, channel="SHOPEE", status="CANCELLED", items_count=1,
            items=json.dumps([{"code": "A", "name": "A", "quantity": 1, "price": 0, "total": 0}]),
        ),
    ])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    assert row.days[0].revenue == 400.0
    assert row.days[0].acos == row.weekly_acos == 12.5


def test_all_cancelled_orders_zeroes_retained_ads_revenue_and_hides_acos(session):
    session.add_all([
        ad("A", spent=50, revenue=500),
        sale(1, "A", 250, status="CANCELLED"),
        sale(2, "A", 250, status="REFUNDED"),
    ])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    dashboard = AdsService.get_dashboard(session, 1, MONDAY, MONDAY)
    assert row.days[0].revenue == 0.0
    assert row.days[0].acos is None
    assert row.weekly_acos is None
    assert dashboard.acos is None


def test_cancellations_in_other_channel_or_tenant_do_not_discount_shopee_acos(session):
    session.add_all([
        ad("A", spent=100, revenue=800, channel="SHOPEE"),
        sale(1, "A", 1000, channel="SHOPEE"),
        sale(2, "A", 1000, channel="AMAZON", status="CANCELLED"),
        sale(3, "A", 1000, channel="SHOPEE", company=2, status="CANCELLED"),
    ])
    session.commit()
    row = AdsService.get_weekly_grid(session, 1, MONDAY)[0]
    dashboard = AdsService.get_dashboard(session, 1, MONDAY, MONDAY)
    assert row.days[0].revenue == 1000.0
    assert row.days[0].acos == row.weekly_acos == dashboard.acos == 10.0


def test_bot_query_grid_summary_reconciles_cross_week_spillover_like_dashboard(session):
    from app.modules.bot_query.service import _summarize_marketing_grid

    sunday = MONDAY + timedelta(days=6)  # 2026-11-15 (end of week 1)
    next_monday = sunday + timedelta(days=1)  # 2026-11-16 (start of week 2)
    session.add_all([
        ad("A", spent=100, revenue=800, orders_with_ads=1, day=sunday),
        ad("A", spent=50, revenue=0, orders_with_ads=0, day=next_monday),
        sale(1, "A", 1000, day=next_monday),
    ])
    session.commit()

    grid_rows = AdsService.get_weekly_grid_range(session, 1, sunday, next_monday)
    summary = _summarize_marketing_grid(grid_rows, start_date=sunday, end_date=next_monday)
    dashboard = AdsService.get_dashboard(session, 1, sunday, next_monday)

    assert summary["totals"]["pareto_ads_revenue"] == pytest.approx(1000.0)
    assert summary["totals"]["acos"] == pytest.approx(dashboard.acos)
    assert summary["by_channel"][0]["pareto_ads_revenue"] == pytest.approx(1000.0)


def test_apply_ads_to_sales_preserves_real_ads_cost_of_other_channels(session):
    shopee_sale = sale(1, "A", 500, channel="SHOPEE")
    tiktok_sale = sale(2, "A", 500, channel="TIKTOK")
    session.add_all([shopee_sale, tiktok_sale])
    session.commit()

    AdsService.upsert_batch(session, 1, [
        AdSpendCreate(product_sku="A", channel="SHOPEE", spend_date=MONDAY, spent=50.0, orders_with_ads=1),
    ])
    session.refresh(shopee_sale)
    assert shopee_sale.real_ads_cost == pytest.approx(50.0)

    AdsService.upsert_batch(session, 1, [
        AdSpendCreate(product_sku="A", channel="TIKTOK", spend_date=MONDAY, spent=20.0, orders_with_ads=1),
    ])
    session.refresh(shopee_sale)
    session.refresh(tiktok_sale)
    assert shopee_sale.real_ads_cost == pytest.approx(50.0)
    assert tiktok_sale.real_ads_cost == pytest.approx(20.0)
