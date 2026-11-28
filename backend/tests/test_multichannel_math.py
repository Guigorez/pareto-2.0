import pytest
from types import SimpleNamespace
from app.modules.purchase.math_logic import calculate_operation_math

def test_multichannel_math_calculation():
    # Build sample item
    item = SimpleNamespace(
        id=1,
        company_id=1,
        product_name="Air Fryer 12L",
        ncm_code="8516.60.00",
        quantity=300,
        unit_fob=29.85,
        unit_exw=0.0,
        quantity_per_carton=1,
        carton_quantity=300,
        carton_length=30.0,
        carton_width=30.0,
        carton_height=30.0,
        carton_cbm=0.027,
        carton_net_weight=5.0,
        carton_gross_weight=6.0,
        unit_net_weight=5000.0,
        unit_gross_weight=6000.0,
        total_cbm=8.1,
        total_net_weight=1500.0,
        total_gross_weight=1800.0,
        total_fob=8955.0,
        ii_tax_rate=0.16,
        ipi_tax_rate=0.0975,
        pis_tax_rate=0.021,
        cofins_tax_rate=0.0965,
        icms_rate=0.026,
        sale_price=530.0,
        voltage_mode="single",
        variants=[],
        ipi_acre_cost=0.0,
        shopee_cost=0.0,
        shopee_coupon_cost=0.0,
        shopee_fixed_cost=0.0,
        other_sales_cost=0.0,
    )

    op = SimpleNamespace(
        id=1,
        exchange_rate=5.30,
        freight_value=14000.0,
        insurance_value=100.0,
        thc_value=0.0,
        freight_agent_fee=25000.0,
        merchant_marine_tax=2000.0,
        storage_fee=5000.0,
        customs_broker_fee=3000.0,
        other_customs_expenses=2000.0,
        siscomex_value=300.0,
        national_transport_cost=1200.0,
        lisa_reception_fee=1680.0,
        icms_fixed_cost=2.60,
        inspection_fee=0.0,
        advisory_fee=1420.0,
        extra_cost=0.0,
        cbm_base=0.0,
        custom_costs=[],
    )

    calculate_operation_math([item], op, {}, 5.30)

    assert item.channel_metrics is not None
    assert set(item.channel_metrics.keys()) == {"shopee", "mercado_livre", "amazon", "magalu", "site", "tiktok", "ponderado"}

    shopee = item.channel_metrics["shopee"]
    assert shopee["commission_rate"] == 0.14
    assert shopee["coupon_rate"] == 0.05
    assert shopee["freight_rate"] == 0.00
    assert shopee["fixed_cost"] == 26.0
    assert shopee["commission_cost"] == round(530.0 * 0.14, 2)
    assert shopee["coupon_cost"] == round(530.0 * 0.05, 2)

    ml = item.channel_metrics["mercado_livre"]
    assert ml["commission_rate"] == 0.16
    assert ml["coupon_rate"] == 0.00
    assert ml["freight_rate"] == 0.12
    assert ml["fixed_cost"] == 0.0
    assert ml["commission_cost"] == round(530.0 * 0.16, 2)
    assert ml["freight_cost"] == round(530.0 * 0.12, 2)

    amazon = item.channel_metrics["amazon"]
    assert amazon["commission_rate"] == 0.12
    assert amazon["coupon_rate"] == 0.00
    assert amazon["freight_rate"] == 0.14
    assert amazon["fixed_cost"] == 0.0
    assert amazon["commission_cost"] == round(530.0 * 0.12, 2)
    assert amazon["freight_cost"] == round(530.0 * 0.14, 2)

    magalu = item.channel_metrics["magalu"]
    assert magalu["commission_rate"] == 0.13
    assert magalu["coupon_rate"] == 0.00
    assert magalu["freight_rate"] == 0.12
    assert magalu["fixed_cost"] == 0.0
    assert magalu["commission_cost"] == round(530.0 * 0.13, 2)
    assert magalu["freight_cost"] == round(530.0 * 0.12, 2)

    site = item.channel_metrics["site"]
    assert site["commission_rate"] == 0.05
    assert site["coupon_rate"] == 0.00
    assert site["freight_rate"] == 0.00
    assert site["fixed_cost"] == 0.0
    assert site["commission_cost"] == round(530.0 * 0.05, 2)
    assert site["freight_cost"] == 0.0

    tiktok = item.channel_metrics["tiktok"]
    assert tiktok["commission_rate"] == 0.0
    assert tiktok["coupon_rate"] == 0.0
    assert tiktok["freight_rate"] == 0.0
    assert tiktok["fixed_cost"] == 0.0
    assert tiktok["commission_cost"] == 0.0
    assert tiktok["freight_cost"] == 0.0

    ponderado = item.channel_metrics["ponderado"]
    assert pytest.approx(ponderado["commission_rate"], rel=1e-3) == 0.1445
    assert pytest.approx(ponderado["coupon_rate"], rel=1e-3) == 0.03
    assert pytest.approx(ponderado["freight_rate"], rel=1e-3) == 0.049
    assert pytest.approx(ponderado["fixed_cost"], rel=1e-3) == 15.6

    # Verify that default item-level attributes match Ponderado
    assert item.unit_final_cost == ponderado["unit_final_cost"]
    assert item.margin_contribution == ponderado["margin_contribution"]
    assert item.margin_net == ponderado["margin_net"]
    assert item.margin_no_difal == ponderado["margin_no_difal"]
    assert "mc_cbm_sem_difal_percent" in ponderado
    assert ponderado["mc_cbm_sem_difal_percent"] == round(item.mc_cbm_sem_difal_percent, 4)
    assert "mc_cbm_sem_difal_percent" in shopee

    # Verify that legacy shopee fields remain populated
    assert item.shopee_cost == shopee["commission_cost"]
    assert item.shopee_coupon_cost == shopee["coupon_cost"]
    assert item.shopee_fixed_cost == shopee["fixed_cost"]



def test_dynamic_price_tier_commission_rules():
    import json
    rules_shopee = [
        {"id":"rule-1","minPrice":0,"maxPrice":79.99,"percent":20,"fixedFee":4,"pixSubsidyPercent":5},
        {"id":"rule-2","minPrice":80,"maxPrice":99.99,"percent":14,"fixedFee":16,"pixSubsidyPercent":5},
        {"id":"rule-3","minPrice":100,"maxPrice":199.99,"percent":14,"fixedFee":20,"pixSubsidyPercent":5},
        {"id":"rule-4","minPrice":200,"maxPrice":499.99,"percent":14,"fixedFee":26,"pixSubsidyPercent":0},
        {"id":"rule-5","minPrice":500,"maxPrice":None,"percent":14,"fixedFee":26,"pixSubsidyPercent":0}
    ]

    configs = {
        "marketplace_SHOPEE_commission_rules": json.dumps(rules_shopee),
        "marketplace_SHOPEE_commission": "14",
        "marketplace_SHOPEE_coupon": "5",
        "marketplace_SHOPEE_freight": "0",
        "marketplace_SHOPEE_fixed_cost": "26.0",
        "marketplace_SHOPEE_share": "60",
        "marketplace_ML_commission": "16",
        "marketplace_ML_freight": "12",
        "marketplace_ML_fixed_cost": "0.0",
        "marketplace_ML_share": "30",
        "marketplace_AMAZON_commission": "12",
        "marketplace_AMAZON_freight": "14",
        "marketplace_AMAZON_fixed_cost": "0.0",
        "marketplace_AMAZON_share": "5",
        "marketplace_MAGALU_commission": "13",
        "marketplace_MAGALU_freight": "12",
        "marketplace_MAGALU_fixed_cost": "0.0",
        "marketplace_MAGALU_share": "5",
        "marketplace_TIKTOK_commission": "12",
        "marketplace_TIKTOK_freight": "7",
        "marketplace_TIKTOK_commission_rules": json.dumps([
            {"id": "tiktok-up-to-50", "minPrice": None, "maxPrice": 50, "percent": 10, "fixedFee": 10, "pixSubsidyPercent": 0},
            {"id": "tiktok-over-50", "minPrice": 50.01, "maxPrice": None, "percent": 6, "fixedFee": 6, "pixSubsidyPercent": 0},
        ]),
    }

    # Case A: Item priced at R$ 60.00 (Rule 1: 20% comm, 5% pix subsidy/coupon, R$ 4.00 fixo)
    item_low = SimpleNamespace(
        id=10, product_name="Mixer Mini", quantity=100, unit_fob=5.0, sale_price=60.0,
        voltage_mode="single", variants=[]
    )
    calculate_operation_math([item_low], None, configs, 5.0)

    tiktok = item_low.channel_metrics["tiktok"]
    assert tiktok["commission_rate"] == 0.06
    assert tiktok["freight_rate"] == 0.07
    assert tiktok["fixed_cost"] == 6.0
    assert tiktok["commission_cost"] == round(60.0 * 0.06, 2)
    assert tiktok["freight_cost"] == round(60.0 * 0.07, 2)

    item_under_50 = SimpleNamespace(
        id=13, product_name="TikTok baixo", quantity=1, unit_fob=5.0, sale_price=50.0,
        voltage_mode="single", variants=[]
    )
    calculate_operation_math([item_under_50], None, configs, 5.0)
    tiktok_under_50 = item_under_50.channel_metrics["tiktok"]
    assert tiktok_under_50["commission_rate"] == 0.10
    assert tiktok_under_50["fixed_cost"] == 10.0

    item_over_50 = SimpleNamespace(
        id=14, product_name="TikTok alto", quantity=1, unit_fob=5.0, sale_price=50.01,
        voltage_mode="single", variants=[]
    )
    calculate_operation_math([item_over_50], None, configs, 5.0)
    tiktok_over_50 = item_over_50.channel_metrics["tiktok"]
    assert tiktok_over_50["commission_rate"] == 0.06
    assert tiktok_over_50["fixed_cost"] == 6.0

    shopee_low = item_low.channel_metrics["shopee"]
    assert pytest.approx(shopee_low["commission_rate"], rel=1e-3) == 0.20 # 20% comissão (Col 73)
    assert pytest.approx(shopee_low["coupon_rate"], rel=1e-3) == 0.05 # 5% cupom/subsídio (Col 74)
    assert shopee_low["fixed_cost"] == 4.0 # R$ 4.00 fixo (Col 75)
    assert shopee_low["commission_cost"] == round(60.0 * 0.20, 2) # 12.00
    assert shopee_low["coupon_cost"] == round(60.0 * 0.05, 2) # 3.00
    assert item_low.shopee_cost == 12.00
    assert item_low.shopee_coupon_cost == 3.00
    assert item_low.shopee_fixed_cost == 4.0

    # Case B: Item priced at R$ 199.90 (Rule 3: 14% comm, 5% pix subsidy/coupon, R$ 20.00 fixo)
    item_airfryer_2l = SimpleNamespace(
        id=11, product_name="Air Fryer 2L", quantity=580, unit_fob=10.30, sale_price=199.90,
        voltage_mode="single", variants=[]
    )
    calculate_operation_math([item_airfryer_2l], None, configs, 5.60)

    shopee_af2 = item_airfryer_2l.channel_metrics["shopee"]
    assert pytest.approx(shopee_af2["commission_rate"], rel=1e-3) == 0.14 # 14% comissão (Col 73)
    assert pytest.approx(shopee_af2["coupon_rate"], rel=1e-3) == 0.05 # 5% cupom/subsídio (Col 74)
    assert shopee_af2["fixed_cost"] == 20.0 # R$ 20.00 fixo (Col 75)
    assert shopee_af2["commission_cost"] == round(199.90 * 0.14, 2)
    assert shopee_af2["coupon_cost"] == round(199.90 * 0.05, 2)
    assert item_airfryer_2l.shopee_cost == round(199.90 * 0.14, 2)
    assert item_airfryer_2l.shopee_coupon_cost == round(199.90 * 0.05, 2)
    assert item_airfryer_2l.shopee_fixed_cost == 20.0

    # Case C: Item priced at R$ 449.90 (Rule 4: 14% comm + 0% pix = 14% + R$ 26.00 fixo)
    item_airfryer_12l = SimpleNamespace(
        id=12, product_name="Air Fryer 12L", quantity=600, unit_fob=29.87, sale_price=449.90,
        voltage_mode="single", variants=[]
    )
    calculate_operation_math([item_airfryer_12l], None, configs, 5.60)

    shopee_af12 = item_airfryer_12l.channel_metrics["shopee"]
    assert pytest.approx(shopee_af12["commission_rate"], rel=1e-3) == 0.14
    assert shopee_af12["fixed_cost"] == 26.0
    assert shopee_af12["commission_cost"] == round(449.90 * 0.14, 2)
    assert item_airfryer_12l.shopee_fixed_cost == 26.0


def test_dual_voltage_variants_tier_rules():
    import json
    rules_shopee = [
        {"id":"rule-3","minPrice":100,"maxPrice":199.99,"percent":14,"fixedFee":20,"pixSubsidyPercent":0},
        {"id":"rule-4","minPrice":200,"maxPrice":499.99,"percent":14,"fixedFee":26,"pixSubsidyPercent":0},
    ]

    configs = {
        "marketplace_SHOPEE_commission_rules": json.dumps(rules_shopee),
        "marketplace_SHOPEE_commission": "14",
        "marketplace_SHOPEE_coupon": "5",
        "marketplace_SHOPEE_freight": "0",
        "marketplace_SHOPEE_fixed_cost": "26.0",
        "marketplace_SHOPEE_share": "60",
        "marketplace_ML_commission": "16",
        "marketplace_ML_freight": "12",
        "marketplace_ML_fixed_cost": "0.0",
        "marketplace_ML_share": "30",
        "marketplace_AMAZON_commission": "12",
        "marketplace_AMAZON_freight": "14",
        "marketplace_AMAZON_fixed_cost": "0.0",
        "marketplace_AMAZON_share": "5",
        "marketplace_MAGALU_commission": "13",
        "marketplace_MAGALU_freight": "12",
        "marketplace_MAGALU_fixed_cost": "0.0",
        "marketplace_MAGALU_share": "5",
    }

    v127 = SimpleNamespace(id=101, voltage="127V", quantity=50, fob_unit_price=10.0, selling_price=190.0) # Tier 3: R$ 20 fixo
    v220 = SimpleNamespace(id=102, voltage="220V", quantity=50, fob_unit_price=10.0, selling_price=210.0) # Tier 4: R$ 26 fixo

    item_dual = SimpleNamespace(
        id=20, product_name="Dual Air Fryer", quantity=100, unit_fob=10.0, sale_price=200.0,
        voltage_mode="dual", variants=[v127, v220]
    )

    calculate_operation_math([item_dual], None, configs, 5.0)

    # Variant 127V (R$ 190.00) resolves to Tier 3 (R$ 20.00 fixed)
    assert v127.shopee_fixed_cost == 20.0
    assert v127.shopee_cost == round(190.0 * 0.14, 2)

    # Variant 220V (R$ 210.00) resolves to Tier 4 (R$ 26.00 fixed)
    assert v220.shopee_fixed_cost == 26.0
    assert v220.shopee_cost == round(210.0 * 0.14, 2)


def test_shopee_zero_pix_subsidy_and_ml_weight_freight_rules():
    """Explicit pixSubsidyPercent=0 suppresses default 5% coupon and ML freight_rules overrides flat %."""
    import json
    from app.modules.sales.margin_engine import DEFAULT_ML_FREIGHT_RULES

    rules_shopee = [
        {"id": "shopee-default", "minPrice": None, "maxPrice": None, "percent": 14, "fixedFee": 26, "pixSubsidyPercent": 0},
    ]
    configs = {
        "marketplace_SHOPEE_commission_rules": json.dumps(rules_shopee),
        "marketplace_ML_freight": "15.5",
        "marketplace_ML_freight_rules": json.dumps(DEFAULT_ML_FREIGHT_RULES),
    }

    # Case 1: 1.5 kg at R$ 250.00 -> ML freight table lookup (R$ 24.65) + Shopee 0% coupon
    v127 = SimpleNamespace(id=201, voltage="127V", quantity=10, fob_unit_price=15.0, selling_price=250.0)
    v220 = SimpleNamespace(id=202, voltage="220V", quantity=10, fob_unit_price=15.0, selling_price=250.0)
    item = SimpleNamespace(
        id=30,
        product_name="Fritadeira 5L",
        quantity=20,
        unit_fob=15.0,
        unit_gross_weight=1500.0,
        quantity_per_carton=1,
        sale_price=250.0,
        voltage_mode="dual",
        variants=[v127, v220],
    )
    calculate_operation_math([item], None, configs, 5.0)

    assert item.channel_metrics["shopee"]["coupon_rate"] == 0.0
    assert item.channel_metrics["shopee"]["coupon_cost"] == 0.0
    assert item.shopee_coupon_cost == 0.0
    assert v127.shopee_coupon_cost == 0.0

    ml = item.channel_metrics["mercado_livre"]
    assert ml["freight_cost"] == 24.65
    assert ml["freight_rate"] == round(24.65 / 250.0, 4)

    # Case 2: Under R$ 79 -> ML freight_rules yields R$ 0.00
    item_cheap = SimpleNamespace(
        id=31,
        product_name="Acessorio",
        quantity=10,
        unit_fob=3.0,
        unit_gross_weight=1500.0,
        quantity_per_carton=1,
        sale_price=50.0,
        voltage_mode="single",
        variants=[],
    )
    calculate_operation_math([item_cheap], None, configs, 5.0)
    assert item_cheap.channel_metrics["mercado_livre"]["freight_cost"] == 0.0
    assert item_cheap.channel_metrics["mercado_livre"]["freight_rate"] == 0.0

    # Case 3: Weight 0 -> falls back to percentage (15.5%)
    item_no_weight = SimpleNamespace(
        id=32,
        product_name="Sem peso",
        quantity=10,
        unit_fob=10.0,
        unit_gross_weight=0.0,
        carton_gross_weight=0.0,
        sale_price=100.0,
        voltage_mode="single",
        variants=[],
    )
    calculate_operation_math([item_no_weight], None, configs, 5.0)
    assert item_no_weight.channel_metrics["mercado_livre"]["freight_cost"] == 15.5
    assert item_no_weight.channel_metrics["mercado_livre"]["freight_rate"] == 0.155
