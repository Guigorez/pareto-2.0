"""Regression tests for the financial projection behind the S&OP matrix."""

import json
from types import SimpleNamespace

from app.modules.sales.sop_finance import calculate_sop_financials


def test_sop_purchase_cash_is_split_into_first_payment_mold_and_nationalization():
    row = SimpleNamespace(
        material_id=1,
        product_sku="SKU-1",
        product_name="Produto 1",
        unit_cost=5.0,
        months=[
            SimpleNamespace(
                year=2026,
                month=1,
                consolidated_qty=0,
                forecast_qty=10,
                target_qty=10,
                target_price=100.0,
                planned_purchase_qty=10,
                projected_stock=10,
            )
        ],
    )
    catalog_item = SimpleNamespace(
        id=1,
        product_name="Produto 1",
        product_sku="SKU-1",
        ncm_code="8516.79.90",
        unit_fob=10.0,
        unit_exw=0.0,
        quantity_per_carton=1,
        carton_length=10.0,
        carton_width=10.0,
        carton_height=10.0,
        carton_net_weight=1.0,
        carton_gross_weight=1.0,
        ii_tax_rate=0.0,
        ipi_tax_rate=0.0,
        pis_tax_rate=0.0,
        cofins_tax_rate=0.0,
        icms_rate=0.0,
        sale_price=100.0,
        voltage_mode="single",
    )

    result = calculate_sop_financials(
        rows=[row],
        months=[(2026, 1)],
        catalog_items=[catalog_item],
        product_profiles=[],
        configs={
            "quick_purchase_premissas": json.dumps(
                {"exchange_rate": 5.0, "freight_value": 100.0, "siscomex_value": 214.5}
            ),
            "commission_percent": "0",
            "freight_percent": "0",
            "tax_percent": "0",
            "ads_percent": "0",
            "logistics_fixed_per_order": "0",
            "logistics_fixed_per_item": "0",
            "fixed_cost_unit": "0",
        },
    )

    month = result["monthly"][0]
    assert month["first_payment"] == 150.0
    assert month["mold"] == 350.0
    assert month["total_import_cash"] == 1377.84
    assert month["nationalization"] == 877.84
    assert result["summary"]["operating_profit"] == 950.0
