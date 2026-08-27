"""Focused tests for sales analytics data-loading helpers."""

from __future__ import annotations

from datetime import date
from types import SimpleNamespace

from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.ads_service import AdsService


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
