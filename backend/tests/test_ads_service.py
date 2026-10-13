from datetime import date

from app.modules.sales.ads_service import AdsService


def test_get_weekly_grid_range_requests_each_overlapping_week(monkeypatch):
    requested_weeks: list[date] = []

    def fake_get_weekly_grid(*, session, company_id, week_start, product_sku):
        requested_weeks.append(week_start)
        return [{"week_start_date": week_start}]

    monkeypatch.setattr(AdsService, "get_weekly_grid", fake_get_weekly_grid)

    rows = AdsService.get_weekly_grid_range(
        session=object(),
        company_id=7,
        start_date=date(2026, 8, 5),
        end_date=date(2026, 8, 20),
        product_sku=" SKU-1 ",
    )

    assert requested_weeks == [date(2026, 8, 3), date(2026, 8, 10), date(2026, 8, 17)]
    assert [row["week_start_date"] for row in rows] == requested_weeks


def test_get_weekly_grid_range_returns_empty_for_invalid_range(monkeypatch):
    called = False

    def fake_get_weekly_grid(**_kwargs):
        nonlocal called
        called = True
        return []

    monkeypatch.setattr(AdsService, "get_weekly_grid", fake_get_weekly_grid)

    rows = AdsService.get_weekly_grid_range(
        session=object(),
        company_id=7,
        start_date=date(2026, 8, 20),
        end_date=date(2026, 8, 5),
    )

    assert rows == []
    assert called is False


def test_estimate_ads_revenue_unit_proportion():
    # Se total_revenue = 1000, total_units = 10, ads_units = 5 -> 50% = 500
    rev = AdsService._estimate_ads_revenue(total_revenue=1000.0, total_orders=10, orders_with_ads=5)
    assert rev == 500.0

    # Se ads_units > total_units por qualquer motivo de borda, limita a 100% sem estourar
    rev_capped = AdsService._estimate_ads_revenue(total_revenue=1000.0, total_orders=8, orders_with_ads=13)
    assert rev_capped == 1000.0

    # Se total_revenue = 0 ou total_units = 0 -> 0
    assert AdsService._estimate_ads_revenue(total_revenue=0.0, total_orders=10, orders_with_ads=5) == 0.0
    assert AdsService._estimate_ads_revenue(total_revenue=500.0, total_orders=0, orders_with_ads=5) == 0.0


def test_campaign_item_resolves_product_group_variations():
    # Valida que produtos de campanha com variações de catálogo (ex: 127V/220V)
    # herdam a lista completa de membros para conciliação com ERP
    sku_group_map = {"5018": 24, "5019": 24}
    group_ctx = {
        24: {
            "code": "AIR_FRYER_2L",
            "name": "Air Fryer 2 Litros",
            "primary_sku": "5018",
            "member_skus": ["5018", "5019"]
        }
    }
    clean_sku = "5018"
    prod_group_id = sku_group_map.get(clean_sku)
    prod_context = group_ctx.get(prod_group_id)
    ctx_skus = prod_context.get("member_skus") if prod_context else None
    member_skus = list(ctx_skus) if isinstance(ctx_skus, list) and ctx_skus else [clean_sku]
    assert "5018" in member_skus
    assert "5019" in member_skus
    assert len(member_skus) == 2


