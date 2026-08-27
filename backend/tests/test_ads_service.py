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
