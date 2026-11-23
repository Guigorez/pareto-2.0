import json
import pytest
from app.modules.sales.margin_engine import (
    normalize_channel_for_config,
    resolve_commission_rule,
    resolve_commission,
    resolve_erp_subsidy_credit,
    resolve_freight,
    resolve_logistics,
    compute_item_economics,
    estimate_marketplace_target_price,
)


def test_normalize_channel_for_config():
    assert normalize_channel_for_config("MERCADO LIVRE") == "ML"
    assert normalize_channel_for_config("MERCADOLIVRE") == "ML"
    assert normalize_channel_for_config("SHOPEE") == "SHOPEE"
    assert normalize_channel_for_config("MAGALU") == "MAGALU"
    assert normalize_channel_for_config("SITE") == "SITE"
    assert normalize_channel_for_config("SITE NOVO ON") == "SITE"
    assert normalize_channel_for_config("SITE NOVOON") == "SITE"
    assert normalize_channel_for_config("TRAY") == "SITE"


def test_resolve_commission_rule_with_brackets():
    configs = {
        "marketplace_ML_commission_rules": json.dumps([
            {"minPrice": 0, "maxPrice": 79.99, "percent": 14.0, "fixedFee": 6.0, "pixSubsidyPercent": 0.0},
            {"minPrice": 80, "maxPrice": None, "percent": 16.0, "fixedFee": 0.0, "pixSubsidyPercent": 0.0},
        ]),
        "marketplace_ML_commission": 15.0,
    }

    # Under 80
    pct, fee, pix = resolve_commission_rule(50.0, "MERCADO LIVRE", configs)
    assert pct == 14.0
    assert fee == 6.0
    assert pix == 0.0

    # Over 80
    pct, fee, pix = resolve_commission_rule(100.0, "MERCADO LIVRE", configs)
    assert pct == 16.0
    assert fee == 0.0

    # Unconfigured channel fallback
    pct, fee, pix = resolve_commission_rule(100.0, "UNKNOWN", {"commission_percent": 12.5})
    assert pct == 12.5
    assert fee == 0.0


def test_resolve_commission():
    configs = {
        "marketplace_ML_commission_rules": json.dumps([
            {"minPrice": 0, "maxPrice": 100, "percent": 15.0, "fixedFee": 5.0, "pixSubsidyPercent": 1.0},
        ])
    }

    # unit_price = 50, qty = 2
    # unit commission = (50 * 0.15) + 5.0 + (50 * 0.01) = 7.5 + 5 + 0.5 = 13.0
    # total commission = 13.0 * 2 = 26.0
    val = resolve_commission(50.0, 2.0, "MERCADO LIVRE", configs)
    assert val == 26.0

    # Real commission takes precedence (including negative ERP convention)
    val_real = resolve_commission(50.0, 2.0, "MERCADO LIVRE", configs, real_commission=22.5)
    assert val_real == 22.5
    val_real_neg = resolve_commission(50.0, 2.0, "MERCADO LIVRE", configs, real_commission=-22.5)
    assert val_real_neg == 22.5


def test_resolve_freight():
    configs = {
        "marketplace_ML_freight": 8.0,
        "freight_percent": 5.0,
    }

    # Flat without real freight
    f1 = resolve_freight(item_total=200.0, revenue_ratio=0.5, configs=configs, channel_name="MERCADO LIVRE")
    assert f1 == 16.0  # 200 * 8%

    # Proportional with real freight (including negative ERP convention)
    f2 = resolve_freight(item_total=200.0, revenue_ratio=0.5, configs=configs, channel_name="MERCADO LIVRE", real_freight=30.0)
    assert f2 == 15.0  # 30 * 0.5
    f3 = resolve_freight(item_total=200.0, revenue_ratio=0.5, configs=configs, channel_name="MERCADO LIVRE", real_freight=-30.0)
    assert f3 == 15.0  # abs(-30) * 0.5


def test_resolve_logistics():
    configs = {
        "logistics_fixed_per_order": 4.0,
        "logistics_fixed_per_item": 1.5,
    }
    # order_fixed * revenue_ratio + item_fixed * qty
    # 4.0 * 0.25 + 1.5 * 2 = 1.0 + 3.0 = 4.0
    log = resolve_logistics(revenue_ratio=0.25, quantity=2.0, configs=configs)
    assert log == 4.0


def test_compute_item_economics_golden():
    configs = {
        "tax_percent": 6.0,
        "marketplace_ML_commission_rules": json.dumps([
            {"minPrice": 0, "maxPrice": 1000, "percent": 15.0, "fixedFee": 0.0, "pixSubsidyPercent": 0.0},
        ]),
        "marketplace_ML_freight": 5.0,
        "logistics_fixed_per_order": 2.0,
        "logistics_fixed_per_item": 1.0,
    }

    # Revenue = 100, Qty = 1, Cost = 40, Ads = 5, Tax credit = 2
    # Commission = 15.0 (15%)
    # Freight = 5.0 (5%)
    # Taxes = 6.0 (6%)
    # Logistics = (2.0 * 1.0) + (1.0 * 1) = 3.0
    # Deductions = 15 + 5 + 6 + 3 = 29.0
    # Total Cost = 40.0
    # Profit = 100 - 40 - 29 - 5 + 2 = 28.0
    # Margin % = 28.0%
    # TACOS = 5.0%
    eco = compute_item_economics(
        item_revenue=100.0,
        quantity=1,
        cost_price=40.0,
        channel_name="MERCADO LIVRE",
        revenue_ratio=1.0,
        configs=configs,
        tax_credit_unit=2.0,
        ads_spend=5.0,
    )

    assert eco.total_revenue == 100.0
    assert eco.total_cost == 40.0
    assert eco.commission == 15.0
    assert eco.freight == 5.0
    assert eco.taxes == 6.0
    assert eco.logistics == 3.0
    assert eco.tax_credit == 2.0
    assert eco.ads == 5.0
    assert eco.profit == pytest.approx(28.0)
    assert eco.margin_pct == pytest.approx(28.0)
    assert eco.tacos == pytest.approx(5.0)


def test_estimate_marketplace_target_price():
    configs = {
        "marketplace_ML_commission_rules": json.dumps([
            {"minPrice": 0, "maxPrice": 1000, "percent": 16.0, "fixedFee": 5.0, "pixSubsidyPercent": 0.0},
        ]),
    }
    price = estimate_marketplace_target_price(
        seed_price=100.0,
        fixed_unit_costs=50.0,
        freight_rate=0.05,
        tax_rate=0.06,
        logistics_rate=0.02,
        ads_rate=0.05,
        target_margin_pct=0.15,
        config_ch="ML",
        configs=configs,
    )
    # Total variable rates = 0.16 + 0.05 + 0.06 + 0.02 + 0.05 + 0.15 = 0.49
    # Expected price = (50 + 5) / (1 - 0.49) = 55 / 0.51 ≈ 107.84
    assert abs(price - (55.0 / 0.51)) < 0.05


def test_erp_subsidy_applies_only_to_realized_erp_sales_not_simulators():
    configs = {
        "tax_percent": 6.0,
        "marketplace_SHOPEE_commission_rules": json.dumps([
            {"minPrice": 0, "maxPrice": 1000, "percent": 14.0, "fixedFee": 20.0, "pixSubsidyPercent": 0.0},
        ]),
        "marketplace_SHOPEE_freight": 0.0,
        "marketplace_SHOPEE_erp_subsidy": 3.0,
        "logistics_fixed_per_order": 0.0,
        "logistics_fixed_per_item": 0.0,
    }

    # Unconsolidated ERP sale gets the 3% credit
    assert resolve_erp_subsidy_credit(200.0, "SHOPEE", configs) == pytest.approx(6.0)

    # Consolidated sale (real_commission present) ignores ERP subsidy to prevent double counting
    assert resolve_erp_subsidy_credit(200.0, "SHOPEE", configs, real_commission=35.0) == 0.0

    # Realized economics reduces deductions by 3% (200*0.14 + 20 = 48 gross comm; 48 - 6 = 42 net; tax = 12)
    eco = compute_item_economics(
        item_revenue=200.0,
        quantity=1,
        cost_price=80.0,
        channel_name="SHOPEE",
        revenue_ratio=1.0,
        configs=configs,
    )
    assert eco.commission == pytest.approx(48.0)
    assert eco.erp_subsidy == pytest.approx(6.0)
    assert eco.profit == pytest.approx(200.0 - 80.0 - (48.0 - 6.0 + 12.0))

    # Target-price simulator MUST ignore marketplace_SHOPEE_erp_subsidy (uses 14%, not 11%)
    target_price = estimate_marketplace_target_price(
        seed_price=150.0,
        fixed_unit_costs=80.0,
        freight_rate=0.0,
        tax_rate=0.06,
        logistics_rate=0.0,
        ads_rate=0.0,
        target_margin_pct=0.20,
        config_ch="SHOPEE",
        configs=configs,
    )
    # (80 + 20) / (1 - (0.14 + 0.06 + 0.20)) = 100 / 0.60 = 166.67
    assert abs(target_price - (100.0 / 0.60)) < 0.05
