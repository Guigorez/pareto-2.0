"""Tests for image_cache, analytics_context, and their integration with AnalyticsService."""

from datetime import date
from types import SimpleNamespace
from typing import Any, List

from app.modules.sales.analytics_context import (
    AnalyticsContext,
    get_financial_configs,
)
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.image_cache import load_sku_to_image_map, register_product_image


class _MockResult:
    def __init__(self, rows: List[Any]) -> None:
        self._rows = rows

    def all(self) -> List[Any]:
        return self._rows

    def scalars(self) -> "_MockResult":
        return self


class _MockSession:
    def __init__(self, select_responses: List[List[Any]]) -> None:
        self._responses = select_responses
        self.call_count = 0

    def execute(self, _query: Any) -> _MockResult:
        if self.call_count < len(self._responses):
            rows = self._responses[self.call_count]
        else:
            rows = []
        self.call_count += 1
        return _MockResult(rows)


def test_register_product_image_indexing_and_overwrite() -> None:
    sku_map: dict[str, str] = {}
    mat_map = {"SKU-A": "MAT-100"}

    # Register initial image
    register_product_image(
        sku_map, "SKU-A", "https://img.com/a1.png", mat_map, overwrite=False
    )
    assert sku_map["SKU-A"] == "https://img.com/a1.png"
    assert sku_map["MAT-100"] == "https://img.com/a1.png"

    # Register without overwrite does not replace
    register_product_image(
        sku_map, "SKU-A", "https://img.com/a2.png", mat_map, overwrite=False
    )
    assert sku_map["SKU-A"] == "https://img.com/a1.png"

    # Register with overwrite replaces
    register_product_image(
        "SKU-A",
        "https://img.com/a3.png",
        sku_to_image=sku_map,
        sku_to_material_id=mat_map,
        overwrite=True,
    )
    assert sku_map["SKU-A"] == "https://img.com/a3.png"
    assert sku_map["MAT-100"] == "https://img.com/a3.png"


def test_load_sku_to_image_map_preloads_profiles_and_purchases() -> None:
    session = _MockSession(
        [
            # 1. ProductProfile query
            [SimpleNamespace(product_sku="SKU-1", image_url="https://img.com/profile1.png")],
            # 2. PurchaseItem query
            [SimpleNamespace(product_sku="SKU-2", photo_url="https://img.com/purchase2.png")],
        ]
    )

    image_map = load_sku_to_image_map(session, company_id=1, sku_to_material_id={"SKU-1": "MAT-1"})
    assert image_map["SKU-1"] == "https://img.com/profile1.png"
    assert image_map["MAT-1"] == "https://img.com/profile1.png"
    assert image_map["SKU-2"] == "https://img.com/purchase2.png"


def test_get_financial_configs_and_delegation() -> None:
    session = _MockSession(
        [
            [
                SimpleNamespace(key="tax_percent", value="5.5"),
                SimpleNamespace(key="commission_percent", value="16.0"),
                SimpleNamespace(key="custom_text", value="not_a_float"),
            ]
        ]
    )

    configs = get_financial_configs(session, company_id=1)
    assert configs["tax_percent"] == 5.5
    assert configs["commission_percent"] == 16.0
    assert configs["custom_text"] == "not_a_float"
    assert configs["freight_percent"] == 0.0

    # AnalyticsService._get_financial_configs delegates to the same source
    session2 = _MockSession(
        [[SimpleNamespace(key="tax_percent", value="10.0")]]
    )
    delegated = AnalyticsService._get_financial_configs(session2, company_id=1)
    assert delegated["tax_percent"] == 10.0


def test_analytics_context_load_populates_all_fields() -> None:
    # Prepare mock responses for each query in AnalyticsContext.load:
    # 1. AppConfig
    # 2. Inventory (if not passed)
    # 3. ProductProfile for tax credits
    # 4. ProductProfile for images
    # 5. PurchaseItem for images
    # 6. Hidden materials (get_hidden_material_ids)
    # 7. AdsProductGroupItem
    session = _MockSession(
        [
            [SimpleNamespace(key="tax_percent", value="6.0")],
            [
                SimpleNamespace(
                    product_sku="SKU-1",
                    tax_credit=2.5,
                    image_url="https://img.com/1.png",
                )
            ],  # consolidated product profile bundle
            [],  # purchase images
            [],  # ad spend
            [],  # group items
        ]
    )

    ctx = AnalyticsContext.load(
        session=session,
        company_id=1,
        start_date=date(2026, 9, 1),
        end_date=date(2026, 9, 9),
        inventory_indexes=({"SKU-1": 15.0, "MAT-1": 15.0}, {"SKU-1": "MAT-1"}),
    )

    assert ctx.configs["tax_percent"] == 6.0
    assert ctx.inv_costs["SKU-1"] == 15.0
    assert ctx.sku_to_material_id["SKU-1"] == "MAT-1"
    assert ctx.tax_credits["SKU-1"] == 2.5
    assert ctx.tax_credits["MAT-1"] == 2.5
    assert ctx.sku_to_image["SKU-1"] == "https://img.com/1.png"
    assert ctx.sku_to_image["MAT-1"] == "https://img.com/1.png"


def test_analytics_context_ignores_camp_and_inactive_ads_groups() -> None:
    session = _MockSession(
        [
            [SimpleNamespace(key="tax_percent", value="6.0")],
            [],  # consolidated product profile bundle
            [],  # purchase images
            [],  # ad_spend
            [
                SimpleNamespace(group_id=20, product_sku="5008", is_primary=True),
                SimpleNamespace(group_id=20, product_sku="5009", is_primary=False),
                SimpleNamespace(group_id=34, product_sku="5000", is_primary=False),
                SimpleNamespace(group_id=34, product_sku="5008", is_primary=False),
                SimpleNamespace(group_id=35, product_sku="5008", is_primary=False),
            ],
            [
                SimpleNamespace(id=20, name="Mixer", code="MIXER_PLASTICO_UNI", channel="GLOBAL", status="active"),
                SimpleNamespace(id=34, name="GMV Max", code="CAMP-GMV Max da Loja", channel="SHOPEE", status="active"),
                SimpleNamespace(id=35, name="Paused", code="PAUSED_GRP", channel="GLOBAL", status="inactive"),
            ],
        ]
    )

    ctx = AnalyticsContext.load(
        session=session,
        company_id=2,
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 23),
        inventory_indexes=({"416": 100.0, "478": 39.59, "479": 39.59}, {"5000": "416", "5008": "478", "5009": "479"}),
    )

    assert ctx.ads_group_map.get("478") == ("478", 2)
    assert "416" not in ctx.ads_group_map
