"""Focused tests for sales analytics data-loading helpers."""

from __future__ import annotations

from datetime import date
from types import SimpleNamespace

from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.ads_service import AdsService
from app.modules.sales.services import SalesAnalyticsService


class _Result:
    def __init__(self, rows: list[SimpleNamespace]) -> None:
        self.rows = rows

    def all(self) -> list[SimpleNamespace]:
        return self.rows


class _Session:
    def __init__(self, rows: list[SimpleNamespace]) -> None:
        self.rows = rows
        self.execute_calls = 0

    def execute(self, _statement: object) -> _Result:
        self.execute_calls += 1
        return _Result(self.rows)


class _ScalarResult:
    def __init__(self, rows: list[SimpleNamespace]) -> None:
        self.rows = rows

    def scalars(self) -> "_ScalarResult":
        return self

    def all(self) -> list[SimpleNamespace]:
        return self.rows


class _AdsSession:
    def __init__(self, rows: list[SimpleNamespace]) -> None:
        self.rows = rows
        self.execute_calls = 0

    def execute(self, _statement: object) -> _ScalarResult:
        self.execute_calls += 1
        return _ScalarResult(self.rows)


def test_build_inventory_indexes_supports_sku_and_material_id() -> None:
    costs, sku_to_material_id = AnalyticsService._build_inventory_indexes(
        [SimpleNamespace(material_id=42, sku=" SKU-1 ", cost_price=12.5)]
    )

    assert costs == {"42": 12.5, "SKU-1": 12.5}
    assert sku_to_material_id == {"SKU-1": "42"}


def test_calculate_sale_costs_reuses_inventory_costs() -> None:
    sale = SimpleNamespace(
        total_cost=0,
        items=[{"code": "SKU-1", "quantity": 2, "cost": 1}],
    )

    costs = SalesAnalyticsService.calculate_sale_costs(
        [sale], {"SKU-1": 12.5}
    )

    assert costs[id(sale)] == 25.0


def test_analytics_cache_evicts_only_the_oldest_entry() -> None:
    AnalyticsService.clear_cache()
    try:
        for index in range(AnalyticsService.CACHE_MAX_ENTRIES + 1):
            AnalyticsService._set_cached(f"cache-{index}", index)

        assert AnalyticsService._get_cached("cache-0") is None
        assert AnalyticsService._get_cached("cache-100") == 100
    finally:
        AnalyticsService.clear_cache()


def test_tax_credits_reuses_a_preloaded_inventory_index() -> None:
    session = _Session(
        [SimpleNamespace(product_sku="SKU-1", tax_credit=1.25)]
    )

    credits = AnalyticsService._get_tax_credits(
        session,
        company_id=7,
        sku_to_mat_id={"SKU-1": "42"},
    )

    assert credits == {"SKU-1": 1.25, "42": 1.25}
    assert session.execute_calls == 1


def test_ads_lookup_reuses_a_preloaded_inventory_index() -> None:
    session = _AdsSession(
        [SimpleNamespace(product_sku=" SKU-1 ", channel="Shopee", spent=7.5)]
    )

    lookup = AdsService.get_ads_lookup(
        session,
        company_id=7,
        start_date=date(2026, 8, 1),
        end_date=date(2026, 8, 7),
        sku_to_material_id={"SKU-1": "42"},
    )

    assert lookup == {("42", "SHOPEE"): 7.5}
    assert session.execute_calls == 1


def test_dashboard_cache_stores_and_retrieves_past_periods() -> None:
    AnalyticsService.clear_cache()
    try:
        start_d = date(2025, 1, 1)
        end_d = date(2025, 12, 31)
        fake_data = {"revenue": 712243.40, "orders": 3000}

        # Cache miss
        assert (
            AnalyticsService.get_cached_dashboard(
                company_id=1, start_date=start_d, end_date=end_d, include_products=False
            )
            is None
        )

        # Set cache
        AnalyticsService.set_cached_dashboard(
            company_id=1,
            start_date=start_d,
            end_date=end_d,
            data=fake_data,
            include_products=False,
        )

        # Cache hit
        cached = AnalyticsService.get_cached_dashboard(
            company_id=1, start_date=start_d, end_date=end_d, include_products=False
        )
        assert cached == fake_data

        # Distinct key for include_products=True
        assert (
            AnalyticsService.get_cached_dashboard(
                company_id=1, start_date=start_d, end_date=end_d, include_products=True
            )
            is None
        )

        # clear_cache clears it
        AnalyticsService.clear_cache()
        assert (
            AnalyticsService.get_cached_dashboard(
                company_id=1, start_date=start_d, end_date=end_d, include_products=False
            )
            is None
        )
    finally:
        AnalyticsService.clear_cache()


def test_clear_cache_also_clears_unified_dashboard_cache() -> None:
    from app.modules.sales.dashboard_service import get_dashboard_cache

    dash_cache = get_dashboard_cache()
    dash_cache.set("dash:test:key", {"ok": True}, ttl=60.0)
    assert dash_cache.get("dash:test:key") is not None

    AnalyticsService.clear_cache()
    assert dash_cache.get("dash:test:key") is None


def test_normalize_search_text() -> None:
    from app.modules.sales.analytics_service import _normalize_search_text

    assert _normalize_search_text("Fritadeira Elétrica 12 Litros") == "fritadeira eletrica 12 litros"
    assert _normalize_search_text("  FRIT-12L-PT  ") == "frit-12l-pt"
    assert _normalize_search_text("Copo Térmico & Inox") == "copo termico & inox"
    assert _normalize_search_text("") == ""


def test_filter_sales_by_product_calculates_proportional_metrics() -> None:
    import json
    from app.modules.sales.dashboard_service import DashboardService
    from app.modules.sales.models import Sale

    # Order with two items: Fritadeira (400) + Copo (100) = 500 total
    sale = Sale(
        id=10,
        company_id=1,
        erp_order_id=1001,
        issue_date=date(2026, 3, 10),
        total_value=500.0,
        total_cost=200.0,
        channel="Mercado Livre",
        status="Aprovado",
        items_count=2,
        items=json.dumps([
            {
                "code": "FRIT-12L",
                "name": "Fritadeira Elétrica Air Fryer 12 Litros Inox",
                "quantity": 1,
                "price": 400.0,
                "total": 400.0,
                "cost": 150.0,
            },
            {
                "code": "COPO-01",
                "name": "Copo Térmico 500ml",
                "quantity": 1,
                "price": 100.0,
                "total": 100.0,
                "cost": 50.0,
            },
        ]),
        city="São Paulo",
        uf="SP",
        difal_amount=20.0,
        real_freight=30.0,
    )

    session = _AdsSession([])  # Empty sale_items_map fallback to JSON
    tokens = ["fritadeira", "12", "litros"]
    filtered = DashboardService._filter_sales_by_product(
        session=session,
        sales=[sale],
        company_id=1,
        search_tokens=tokens,
        inv_costs={"FRIT-12L": 150.0},
    )

    assert len(filtered) == 1
    f_sale = filtered[0]
    assert f_sale.id == 10
    # 400/500 ratio = 0.8 => 500 * 0.8 = 400.0
    assert f_sale.total_value == 400.0
    assert f_sale.items_count == 1
    assert f_sale.total_cost == 150.0
    assert f_sale.difal_amount == 16.0  # 20 * 0.8
    assert f_sale.real_freight == 24.0  # 30 * 0.8

    # Items array contains ONLY the matched item
    parsed_items = json.loads(f_sale.items)
    assert len(parsed_items) == 1
    assert parsed_items[0]["code"] == "FRIT-12L"


def test_filter_sales_by_product_excludes_non_matching_orders() -> None:
    import json
    from app.modules.sales.dashboard_service import DashboardService
    from app.modules.sales.models import Sale

    sale = Sale(
        id=20,
        company_id=1,
        erp_order_id=1002,
        issue_date=date(2026, 3, 11),
        total_value=80.0,
        total_cost=30.0,
        channel="Shopee",
        status="Aprovado",
        items_count=1,
        items=json.dumps([
            {
                "code": "COPO-01",
                "name": "Copo Térmico 500ml",
                "quantity": 1,
                "price": 80.0,
                "total": 80.0,
            }
        ]),
    )

    session = _AdsSession([])
    tokens = ["fritadeira"]
    filtered = DashboardService._filter_sales_by_product(
        session=session,
        sales=[sale],
        company_id=1,
        search_tokens=tokens,
    )

    assert len(filtered) == 0


def test_dashboard_cache_key_includes_product_search() -> None:
    from app.modules.sales.dashboard_service import DashboardService

    key_unfiltered = DashboardService._build_cache_key(
        company_id=1,
        start_date=date(2026, 3, 1),
        end_date=date(2026, 3, 10),
        include_products=True,
        include_previous=False,
        include_month=False,
        previous_start=None,
        previous_end=None,
    )

    key_filtered = DashboardService._build_cache_key(
        company_id=1,
        start_date=date(2026, 3, 1),
        end_date=date(2026, 3, 10),
        include_products=True,
        include_previous=False,
        include_month=False,
        previous_start=None,
        previous_end=None,
        product_search="Fritadeira 12L",
    )

    assert key_unfiltered != key_filtered
    assert ":prod=fritadeira 12l" in key_filtered


def test_dashboard_cache_key_includes_channel() -> None:
    from app.modules.sales.dashboard_service import DashboardService

    key_unfiltered = DashboardService._build_cache_key(
        company_id=1,
        start_date=date(2026, 3, 1),
        end_date=date(2026, 3, 10),
        include_products=True,
        include_previous=False,
        include_month=False,
        previous_start=None,
        previous_end=None,
    )

    key_filtered = DashboardService._build_cache_key(
        company_id=1,
        start_date=date(2026, 3, 1),
        end_date=date(2026, 3, 10),
        include_products=True,
        include_previous=False,
        include_month=False,
        previous_start=None,
        previous_end=None,
        product_search="Fritadeira",
        channel="TikTok",
    )

    assert key_unfiltered != key_filtered
    assert ":prod=fritadeira" in key_filtered
    assert ":chan=tiktok" in key_filtered


def test_filter_sales_by_channel() -> None:
    from app.modules.sales.dashboard_service import DashboardService
    from app.modules.sales.models import Sale

    s1 = Sale(
        id=1, company_id=1, erp_order_id=101, issue_date=date(2026, 3, 1),
        total_value=100.0, total_cost=40.0, channel="SHOPEE ANIMO SHOP", status="Aprovado", items_count=1, items="[]",
    )
    s2 = Sale(
        id=2, company_id=1, erp_order_id=102, issue_date=date(2026, 3, 2),
        total_value=200.0, total_cost=80.0, channel="TIKTOK ANIMO SHOP", status="Aprovado", items_count=2, items="[]",
    )
    s3 = Sale(
        id=3, company_id=1, erp_order_id=103, issue_date=date(2026, 3, 3),
        total_value=300.0, total_cost=120.0, channel="MERCADO LIVRE", status="Aprovado", items_count=3, items="[]",
    )

    sales = [s1, s2, s3]

    # Test filtering by "TikTok" matches "TIKTOK ANIMO SHOP"
    tiktok_sales = DashboardService._filter_sales_by_channel(sales, "TikTok")
    assert len(tiktok_sales) == 1
    assert tiktok_sales[0].id == 2

    # Test filtering by "Shopee" matches "SHOPEE ANIMO SHOP"
    shopee_sales = DashboardService._filter_sales_by_channel(sales, "Shopee")
    assert len(shopee_sales) == 1
    assert shopee_sales[0].id == 1

    # Test filtering by "Mercado Livre" matches "MERCADO LIVRE"
    ml_sales = DashboardService._filter_sales_by_channel(sales, "MERCADO LIVRE")
    assert len(ml_sales) == 1
    assert ml_sales[0].id == 3

    # Non-matching returns empty
    amazon_sales = DashboardService._filter_sales_by_channel(sales, "Amazon")
    assert len(amazon_sales) == 0


def test_calculate_channel_performance() -> None:
    from app.modules.sales.services import SalesAnalyticsService
    from app.modules.sales.models import Sale

    s1 = Sale(
        id=1, company_id=1, erp_order_id=101, issue_date=date(2026, 3, 1),
        total_value=750.0, total_cost=200.0, channel="SHOPEE ANIMO SHOP", status="Aprovado", items_count=6, items="[]",
    )
    s2 = Sale(
        id=2, company_id=1, erp_order_id=102, issue_date=date(2026, 3, 2),
        total_value=250.0, total_cost=80.0, channel="TIKTOK ANIMO SHOP", status="Aprovado", items_count=2, items="[]",
    )

    perf = SalesAnalyticsService.calculate_channel_performance([s1, s2])
    assert len(perf) == 2
    assert perf[0].channel_name == "SHOPEE"
    assert perf[0].revenue == 750.0
    assert perf[0].volume == 6
    assert perf[0].share_percent == 75.0

    assert perf[1].channel_name == "TIKTOK"
    assert perf[1].revenue == 250.0
    assert perf[1].volume == 2
    assert perf[1].share_percent == 25.0


def test_parse_channels_param() -> None:
    from app.modules.sales.dashboard_service import DashboardService

    assert DashboardService._parse_channels_param(channels="SHOPEE, TIKTOK") == ["SHOPEE", "TIKTOK"]
    assert DashboardService._parse_channels_param(channels=["SHOPEE", "MERCADO LIVRE"]) == ["SHOPEE", "MERCADO LIVRE"]
    assert DashboardService._parse_channels_param(channel="TIKTOK", channels="SHOPEE,TIKTOK") == ["TIKTOK", "SHOPEE"]
    assert DashboardService._parse_channels_param(channels=None, channel=None) == []


def test_filter_sales_by_multiple_channels() -> None:
    from app.modules.sales.dashboard_service import DashboardService
    from app.modules.sales.models import Sale

    s1 = Sale(
        id=1, company_id=1, erp_order_id=101, issue_date=date(2026, 3, 1),
        total_value=100.0, total_cost=40.0, channel="SHOPEE ANIMO SHOP", status="Aprovado", items_count=1, items="[]",
    )
    s2 = Sale(
        id=2, company_id=1, erp_order_id=102, issue_date=date(2026, 3, 2),
        total_value=200.0, total_cost=80.0, channel="TIKTOK ANIMO SHOP", status="Aprovado", items_count=2, items="[]",
    )
    s3 = Sale(
        id=3, company_id=1, erp_order_id=103, issue_date=date(2026, 3, 3),
        total_value=300.0, total_cost=120.0, channel="MERCADO LIVRE", status="Aprovado", items_count=3, items="[]",
    )

    sales = [s1, s2, s3]

    # Test filtering by multiple channels via list
    multi_sales = DashboardService._filter_sales_by_channel(sales, ["Shopee", "TikTok"])
    assert len(multi_sales) == 2
    assert {s.id for s in multi_sales} == {1, 2}

    # Test filtering by comma-separated string
    multi_str_sales = DashboardService._filter_sales_by_channel(sales, "Shopee, TikTok")
    assert len(multi_str_sales) == 2
    assert {s.id for s in multi_str_sales} == {1, 2}

    # Test filtering single channel in list
    ml_sales = DashboardService._filter_sales_by_channel(sales, ["Mercado Livre"])
    assert len(ml_sales) == 1
    assert ml_sales[0].id == 3


def test_dashboard_cache_key_includes_multiple_channels() -> None:
    from app.modules.sales.dashboard_service import DashboardService

    key = DashboardService._build_cache_key(
        company_id=1,
        start_date=date(2026, 3, 1),
        end_date=date(2026, 3, 10),
        include_products=True,
        include_previous=False,
        include_month=False,
        previous_start=None,
        previous_end=None,
        channels=["TikTok", "Shopee"],
    )

    # Should be sorted alphabetically in the key
    assert ":chan=shopee,tiktok" in key




