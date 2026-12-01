import json
import pytest
from app.modules.sales.margin_engine import (
    DEFAULT_ML_FREIGHT_RULES,
    FINANCIAL_CONFIG_DEFAULTS,
    normalize_channel_for_config,
    resolve_billed_weight_kg,
    resolve_commission_rule,
    resolve_commission,
    resolve_erp_subsidy_credit,
    resolve_freight,
    resolve_freight_rule_amount,
    resolve_logistics,
    resolve_tax_breakdown,
    resolve_tax_rate,
    resolve_taxes,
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


def test_erp_subsidy_supports_per_bracket_override_with_channel_fallback():
    configs = {
        "tax_percent": 0.0,
        "marketplace_SHOPEE_commission_rules": json.dumps([
            {"minPrice": 0, "maxPrice": 79.99, "percent": 20.0, "fixedFee": 4.5, "pixSubsidyPercent": 0.0, "erpSubsidyPercent": 0.8},
            {"minPrice": 80, "maxPrice": 199.99, "percent": 14.0, "fixedFee": 20.0, "pixSubsidyPercent": 0.0, "erpSubsidyPercent": 6.0},
            {"minPrice": 200, "maxPrice": None, "percent": 14.0, "fixedFee": 26.0, "pixSubsidyPercent": 0.0},
        ]),
        "marketplace_SHOPEE_freight": 0.0,
        "marketplace_SHOPEE_erp_subsidy": 5.8,
        "logistics_fixed_per_order": 0.0,
        "logistics_fixed_per_item": 0.0,
    }

    # <80 bracket uses its own 0.8% subsidy instead of channel-wide 5.8%
    eco_low = compute_item_economics(
        item_revenue=50.0,
        quantity=1,
        cost_price=20.0,
        channel_name="SHOPEE",
        revenue_ratio=1.0,
        configs=configs,
    )
    assert eco_low.erp_subsidy == pytest.approx(50.0 * 0.008)

    # 80-199.99 bracket uses 6.0%
    eco_mid = compute_item_economics(
        item_revenue=150.0,
        quantity=1,
        cost_price=60.0,
        channel_name="SHOPEE",
        revenue_ratio=1.0,
        configs=configs,
    )
    assert eco_mid.erp_subsidy == pytest.approx(150.0 * 0.06)

    # 200+ rule omits erpSubsidyPercent, so it falls back to channel-wide 5.8%
    eco_high = compute_item_economics(
        item_revenue=250.0,
        quantity=1,
        cost_price=100.0,
        channel_name="SHOPEE",
        revenue_ratio=1.0,
        configs=configs,
    )
    assert eco_high.erp_subsidy == pytest.approx(250.0 * 0.058)

    # Explicit 0.0% bracket override must still beat channel fallback
    configs_zero = {
        **configs,
        "marketplace_SHOPEE_commission_rules": json.dumps([
            {"minPrice": 0, "maxPrice": 79.99, "percent": 20.0, "fixedFee": 4.5, "pixSubsidyPercent": 0.0, "erpSubsidyPercent": 0.0},
        ]),
    }
    assert resolve_erp_subsidy_credit(75.0, "SHOPEE", configs_zero, unit_price=75.0) == 0.0


def test_resolve_taxes_with_channel_and_pe_difal_stacking():
    configs = dict(FINANCIAL_CONFIG_DEFAULTS)
    assert configs["tax_percent"] == 8.5
    assert configs["marketplace_SHOPEE_difal"] == 1.0
    assert configs["marketplace_ML_difal"] == 1.5
    assert configs["state_PE_difal"] == 5.0

    # Fora de PE: 8.5% geral + DIFAL do canal
    assert resolve_tax_rate(configs, channel_name="MAGALU", uf="SP") == pytest.approx(0.085)
    assert resolve_tax_rate(configs, channel_name="SHOPEE ANIMO SHOP", uf="SP") == pytest.approx(0.095)
    assert resolve_tax_rate(configs, channel_name="MERCADO LIVRE", uf="RJ") == pytest.approx(0.100)

    # Em Pernambuco (PE): soma +5.0% sobre imposto geral e DIFAL do canal
    assert resolve_tax_rate(configs, channel_name="MAGALU", uf="PE") == pytest.approx(0.135)
    assert resolve_tax_rate(configs, channel_name="SHOPEE", uf="pe") == pytest.approx(0.145)
    assert resolve_tax_rate(configs, channel_name="MERCADO LIVRE", uf="PE") == pytest.approx(0.150)

    # Simuladores / Luneta (sem UF): include_state_difal=False ignora PE
    base_pct, ch_pct, uf_pct, total_pct = resolve_tax_breakdown(
        configs, channel_name="SHOPEE", uf="PE", include_state_difal=False
    )
    assert (base_pct, ch_pct, uf_pct, total_pct) == (8.5, 1.0, 0.0, 9.5)
    assert resolve_taxes(1000.0, configs, channel_name="MERCADO LIVRE", uf="PE") == pytest.approx(150.0)

    eco = compute_item_economics(
        item_revenue=100.0,
        quantity=1,
        cost_price=40.0,
        channel_name="SHOPEE",
        revenue_ratio=1.0,
        configs=configs,
        uf="PE",
    )
    assert eco.taxes == pytest.approx(14.5)
    assert eco.profit == pytest.approx(100.0 - 40.0 - 14.5)


def test_resolve_billed_weight_kg_and_ml_freight_rules():
    # Cubic weight under 5 kg -> uses physical weight
    assert resolve_billed_weight_kg(1.5, 33.0, 10.0, 33.0) == 1.5
    # Cubic weight >= 5 kg (60*27*60/6000 = 16.2) -> uses max(physical, cubic)
    assert resolve_billed_weight_kg(1.1, 60.0, 27.0, 60.0) == pytest.approx(16.2)
    assert resolve_billed_weight_kg(None, None, None, None) is None

    configs = {
        "marketplace_ML_commission": 16.0,
        "marketplace_ML_freight": 15.5,
        "marketplace_ML_freight_rules": json.dumps(DEFAULT_ML_FREIGHT_RULES),
        "tax_percent": 8.5,
        "marketplace_ML_difal": 1.5,
        "logistics_fixed_per_order": 0.0,
        "logistics_fixed_per_item": 0.0,
    }

    # Price under R$ 79 -> freight R$ 0.00 when rules & weight exist
    assert resolve_freight_rule_amount(75.0, 1.5, "MERCADO LIVRE", configs) == 0.0
    assert resolve_freight(75.0, 1.0, configs, "MERCADO LIVRE", unit_price=75.0, quantity=1, weight_kg=1.5) == 0.0

    # Price R$ 110 (tier 100-119.99), weight 1.5 kg -> R$ 16.85/unit * qty 2 = 33.70
    assert resolve_freight(
        220.0, 1.0, configs, "MERCADO LIVRE", unit_price=110.0, quantity=2, weight_kg=1.5
    ) == pytest.approx(33.70)

    # Without weight -> falls back to percentage (15.5% of 220 = 34.10)
    assert resolve_freight(
        220.0, 1.0, configs, "MERCADO LIVRE", unit_price=110.0, quantity=2, weight_kg=None
    ) == pytest.approx(34.10)

    # Real order freight still wins over rule table
    assert resolve_freight(
        220.0, 0.5, configs, "MERCADO LIVRE", real_freight=-40.0, use_raw=False, unit_price=110.0, quantity=2, weight_kg=1.5
    ) == pytest.approx(20.0)

    # Economics and target price use weight-based freight
    eco = compute_item_economics(
        item_revenue=110.0,
        quantity=1,
        cost_price=50.0,
        channel_name="MERCADO LIVRE",
        revenue_ratio=1.0,
        configs=configs,
        weight_kg=1.5,
    )
    assert eco.freight == pytest.approx(16.85)
    assert eco.taxes == pytest.approx(11.0)  # 8.5% + 1.5% ML DIFAL

    target_price = estimate_marketplace_target_price(
        seed_price=110.0,
        fixed_unit_costs=50.0,
        freight_rate=0.155,
        tax_rate=0.10,
        logistics_rate=0.0,
        ads_rate=0.0,
        target_margin_pct=0.20,
        config_ch="ML",
        configs=configs,
        weight_kg=1.5,
    )
    # In tier R$120-149.99, 1.5kg -> 19.25: (50 + 19.25) / (1 - (0.16 + 0.10 + 0.20)) = 69.25 / 0.54
    assert target_price == pytest.approx(69.25 / 0.54, abs=0.05)


def test_golden_margin_parity_contract():
    """Validate backend margin_engine against the shared Frontend/Backend golden parity fixture."""
    from pathlib import Path
    from app.modules.sales.margin_engine import normalize_channel_for_config

    fixture_path = Path(__file__).resolve().parents[2] / "docs" / "contracts" / "margin_parity_golden.json"
    golden = json.loads(fixture_path.read_text(encoding="utf-8"))

    for case in golden["economics_cases"]:
        cfg_key = normalize_channel_for_config(case["channel"])
        mkt_cfg = case["marketplace_config"]
        configs = {
            **case["global_configs"],
            f"marketplace_{cfg_key}_commission": mkt_cfg.get("commission", 0.0),
            f"marketplace_{cfg_key}_freight": mkt_cfg.get("freight", 0.0),
            f"marketplace_{cfg_key}_difal": mkt_cfg.get("difal", 0.0),
        }
        if mkt_cfg.get("commissionRules"):
            configs[f"marketplace_{cfg_key}_commission_rules"] = json.dumps(mkt_cfg["commissionRules"])
        if case.get("use_default_ml_freight_rules"):
            configs[f"marketplace_{cfg_key}_freight_rules"] = json.dumps(DEFAULT_ML_FREIGHT_RULES)

        if "physical_weight_kg" in case:
            billed_weight = resolve_billed_weight_kg(
                case["physical_weight_kg"],
                case.get("length_cm"),
                case.get("width_cm"),
                case.get("height_cm"),
            )
        else:
            billed_weight = case.get("weight_kg")

        eco = compute_item_economics(
            item_revenue=case["unit_price"] * case["volume"],
            quantity=case["volume"],
            cost_price=case["cmv"],
            channel_name=case["channel"],
            revenue_ratio=1.0,
            configs=configs,
            tax_credit_unit=case.get("tax_credit_per_unit", 0.0),
            weight_kg=billed_weight,
        )
        exp = case["expected"]
        assert eco.commission == pytest.approx(exp["commission"], abs=0.01), case["name"]
        assert eco.freight == pytest.approx(exp["freight"], abs=0.01), case["name"]
        assert eco.taxes == pytest.approx(exp["taxes"], abs=0.01), case["name"]
        assert eco.profit == pytest.approx(exp["net_profit"], abs=0.01), case["name"]
        assert eco.margin_pct == pytest.approx(exp["margin_pct"], abs=0.02), case["name"]

    for tcase in golden["target_price_cases"]:
        cfg_key = normalize_channel_for_config(tcase["channel"])
        mkt_cfg = tcase["marketplace_config"]
        configs = {
            **tcase["global_configs"],
            f"marketplace_{cfg_key}_commission": mkt_cfg.get("commission", 0.0),
            f"marketplace_{cfg_key}_freight": mkt_cfg.get("freight", 0.0),
            f"marketplace_{cfg_key}_difal": mkt_cfg.get("difal", 0.0),
        }
        if mkt_cfg.get("commissionRules"):
            configs[f"marketplace_{cfg_key}_commission_rules"] = json.dumps(mkt_cfg["commissionRules"])
        if tcase.get("use_default_ml_freight_rules"):
            configs[f"marketplace_{cfg_key}_freight_rules"] = json.dumps(DEFAULT_ML_FREIGHT_RULES)

        freight_rate = mkt_cfg.get("freight", tcase["global_configs"]["freight_percent"]) / 100.0
        tax_rate = (tcase["global_configs"]["tax_percent"] + mkt_cfg.get("difal", 0.0)) / 100.0
        fixed_unit_costs = tcase["cmv"] - tcase.get("tax_credit_per_unit", 0.0)

        target_price = estimate_marketplace_target_price(
            seed_price=tcase["seed_price"],
            fixed_unit_costs=fixed_unit_costs,
            freight_rate=freight_rate,
            tax_rate=tax_rate,
            logistics_rate=0.0,
            ads_rate=0.0,
            target_margin_pct=tcase["target_margin_pct"] / 100.0,
            config_ch=cfg_key,
            configs=configs,
            weight_kg=tcase.get("weight_kg"),
        )
        assert target_price == pytest.approx(tcase["expected_target_price"], abs=0.02), tcase["name"]
