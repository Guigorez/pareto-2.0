"""Modular pure calculation stages for purchase/import simulation math."""

from __future__ import annotations

import json
import math

from app.modules.sales.margin_engine import (
    normalize_channel_for_config,
    parse_freight_rules,
    resolve_billed_weight_kg,
    resolve_freight_rule_amount,
)


def _resolve_item_billed_weight_kg(item) -> float | None:
    """Resolve per-unit billed weight (kg) without inflating via multi-unit master cartons."""
    gw_g = float(getattr(item, "unit_gross_weight", 0.0) or 0.0)
    qty_per_carton = int(getattr(item, "quantity_per_carton", 0) or 0)
    carton_gw = float(getattr(item, "carton_gross_weight", 0.0) or 0.0)
    if gw_g <= 0 and qty_per_carton > 0 and carton_gw > 0:
        gw_g = (carton_gw / qty_per_carton) * 1000.0
    weight_kg = (gw_g / 1000.0) if gw_g > 0 else 0.0
    if weight_kg <= 0:
        return None
    if qty_per_carton == 1:
        return resolve_billed_weight_kg(
            weight_kg,
            getattr(item, "carton_length", None),
            getattr(item, "carton_width", None),
            getattr(item, "carton_height", None),
        )
    return resolve_billed_weight_kg(weight_kg)


def _resolve_channel_freight(
    channel_key: str,
    sale_price: float,
    weight_kg: float | None,
    default_freight_rate: float,
    parsed_freight_rules_by_channel: dict,
) -> tuple[float, float]:
    """Resolve channel freight (currency, effective decimal rate) using freight_rules when present."""
    if (
        sale_price > 0
        and weight_kg is not None
        and weight_kg > 0
        and parsed_freight_rules_by_channel
    ):
        rules = parsed_freight_rules_by_channel.get(channel_key.lower())
        if rules is not None:
            norm_ch = normalize_channel_for_config(channel_key)
            rule_amount = resolve_freight_rule_amount(
                unit_price=sale_price,
                weight_kg=weight_kg,
                channel_name=norm_ch,
                configs={f"marketplace_{norm_ch}_freight_rules": rules},
            )
            if rule_amount is not None:
                c_freight = round(rule_amount, 2)
                eff_rate = (c_freight / sale_price) if sale_price > 0 else 0.0
                return c_freight, eff_rate
    c_freight = round(sale_price * default_freight_rate, 2)
    return c_freight, default_freight_rate


def round_excel(val: float, decimals: int = 2) -> float:
    factor = 10 ** decimals
    return math.floor(val * factor + 0.5) / factor


def calculate_siscomex(num_items: int) -> float:
    if num_items <= 1:
        return 214.50
    elif num_items == 2:
        return 246.00
    return 246.00 + ((num_items - 2) * 31.50)


def resolve_channel_commission_rules(
    channel_key: str,
    sale_price: float,
    parsed_rules_by_channel: dict,
    default_comm_rate: float,
    default_fixed_fee: float,
    default_coupon_rate: float = 0.0,
) -> tuple[float, float, float]:
    """Resolve dynamic channel commission tier rules or fall back to channel defaults."""
    rules = parsed_rules_by_channel.get(channel_key.lower()) if parsed_rules_by_channel else None
    if not rules or sale_price <= 0:
        return default_comm_rate, default_fixed_fee, default_coupon_rate

    for rule in rules:
        min_p = rule.get("minPrice")
        max_p = rule.get("maxPrice")
        above_min = min_p is None or sale_price >= (float(min_p) - 1e-5)
        below_max = max_p is None or sale_price <= (float(max_p) + 1e-5)
        if above_min and below_max:
            comm_pct = (
                (float(rule.get("percent", 0.0)) / 100.0)
                if rule.get("percent") is not None
                else default_comm_rate
            )
            fixed = (
                float(rule.get("fixedFee", 0.0))
                if rule.get("fixedFee") is not None
                else default_fixed_fee
            )
            pix_sub = (
                (float(rule.get("pixSubsidyPercent", 0.0)) / 100.0)
                if rule.get("pixSubsidyPercent") is not None
                else default_coupon_rate
            )
            return comm_pct, fixed, pix_sub

    return default_comm_rate, default_fixed_fee, default_coupon_rate


_ITEM_DEFAULTS = (
    ("quantity", 0),
    ("unit_fob", 0.0),
    ("quantity_per_carton", 1),
    ("carton_length", 0.0),
    ("carton_width", 0.0),
    ("carton_height", 0.0),
    ("carton_net_weight", 0.0),
    ("carton_gross_weight", 0.0),
    ("ii_tax_rate", 0.0),
    ("ipi_tax_rate", 0.0),
    ("pis_tax_rate", 0.0),
    ("cofins_tax_rate", 0.0),
    ("icms_rate", 0.0),
    ("extra_cost", 0.0),
    ("inland_cost", 0.0),
    ("fca_cost", 0.0),
    ("coaching_cost", 0.0),
    ("sale_price", 0.0),
    ("market_price_comp", 0.0),
    ("our_price", 0.0),
    ("difal_venda_cost", 0.0),
    ("icms_venda_cost", 0.0),
    ("pis_cofins_venda_cost", 0.0),
    ("shopee_cost", 0.0),
    ("shopee_coupon_cost", 0.0),
    ("other_sales_cost", 0.0),
    ("icms_acre_cost", 0.0),
    ("ipi_acre_cost", 0.0),
    ("pis_cofins_acre_cost", 0.0),
    ("difal_cost", 0.0),
    ("pis_cofins_shopee_cost", 0.0),
    ("inland_freight_cost", 0.0),
)

_VARIANT_DEFAULTS = (
    ("fob_unit_price", 0.0),
    ("selling_price", 0.0),
    ("quantity", 0),
)

_OP_DEFAULTS = (
    ("exchange_rate", 1.0),
    ("freight_value", 0.0),
    ("insurance_value", 0.0),
    ("thc_value", 0.0),
    ("freight_agent_fee", 0.0),
    ("merchant_marine_tax", 0.0),
    ("storage_fee", 0.0),
    ("siscomex_value", 0.0),
    ("customs_broker_fee", 0.0),
    ("li_licensing_fee", 0.0),
    ("other_customs_expenses", 0.0),
    ("lisa_reception_fee", 0.0),
    ("icms_fixed_cost", 0.0),
    ("extra_cost", 0.0),
    ("advisory_fee", 0.0),
    ("national_transport_cost", 0.0),
)

_STANDARD_CUSTOM_COST_IDS = frozenset({
    "exchange_rate",
    "freight_value",
    "insurance_value",
    "thc_value",
    "freight_agent_fee",
    "merchant_marine_tax",
    "storage_fee",
    "siscomex_value",
    "customs_broker_fee",
    "li_licensing_fee",
    "other_customs_expenses",
    "lisa_reception_fee",
    "icms_fixed_cost",
    "inspection_fee",
    "advisory_fee",
    "national_transport_cost",
})


def normalize_operation_inputs(all_items: list, op) -> None:
    """Normalize missing numeric attributes on items, variants, and operation."""
    for item in all_items:
        for attr, default in _ITEM_DEFAULTS:
            if getattr(item, attr, None) is None:
                setattr(item, attr, default)
        if getattr(item, "variants", None):
            for v in item.variants:
                for attr, default in _VARIANT_DEFAULTS:
                    if getattr(v, attr, None) is None:
                        setattr(v, attr, default)
    if op:
        for attr, default in _OP_DEFAULTS:
            if getattr(op, attr, None) is None:
                setattr(op, attr, default)


def parse_channel_config(configs: dict) -> dict:
    """Extract tax rates, multichannel definitions, shares, and dynamic tier rules."""
    def get_cfg_rate(key: str, default: float) -> float:
        val = configs.get(key)
        if val is None:
            return default
        try:
            f = float(val)
            return f / 100.0 if f > 1.0 else f
        except (TypeError, ValueError):
            return default

    def get_cfg_float(key: str, default: float) -> float:
        val = configs.get(key)
        try:
            return float(val) if val is not None else default
        except (TypeError, ValueError):
            return default

    channels_def = [
        {
            "key": "shopee",
            "name": "Shopee",
            "commission": get_cfg_rate("marketplace_SHOPEE_commission", 0.14),
            "coupon": get_cfg_rate("marketplace_SHOPEE_coupon", 0.05),
            "freight": get_cfg_rate("marketplace_SHOPEE_freight", 0.00),
            "fixed": get_cfg_float("marketplace_SHOPEE_fixed_cost", get_cfg_float("shopee_fixed_cost", 26.00)),
            "share": get_cfg_rate("marketplace_SHOPEE_share", 0.60),
        },
        {
            "key": "mercado_livre",
            "name": "Mercado Livre",
            "commission": get_cfg_rate("marketplace_ML_commission", 0.16),
            "coupon": get_cfg_rate("marketplace_ML_coupon", 0.00),
            "freight": get_cfg_rate("marketplace_ML_freight", 0.12),
            "fixed": get_cfg_float("marketplace_ML_fixed_cost", 0.00),
            "share": get_cfg_rate("marketplace_ML_share", 0.30),
        },
        {
            "key": "amazon",
            "name": "Amazon",
            "commission": get_cfg_rate("marketplace_AMAZON_commission", 0.12),
            "coupon": get_cfg_rate("marketplace_AMAZON_coupon", 0.00),
            "freight": get_cfg_rate("marketplace_AMAZON_freight", 0.14),
            "fixed": get_cfg_float("marketplace_AMAZON_fixed_cost", 0.00),
            "share": get_cfg_rate("marketplace_AMAZON_share", 0.05),
        },
        {
            "key": "magalu",
            "name": "Magalu",
            "commission": get_cfg_rate("marketplace_MAGALU_commission", 0.13),
            "coupon": get_cfg_rate("marketplace_MAGALU_coupon", 0.00),
            "freight": get_cfg_rate("marketplace_MAGALU_freight", 0.12),
            "fixed": get_cfg_float("marketplace_MAGALU_fixed_cost", 0.00),
            "share": get_cfg_rate("marketplace_MAGALU_share", 0.05),
        },
        {
            "key": "site",
            "name": "Site",
            "commission": get_cfg_rate("marketplace_SITE_commission", 0.05),
            "coupon": get_cfg_rate("marketplace_SITE_coupon", 0.00),
            "freight": get_cfg_rate("marketplace_SITE_freight", 0.00),
            "fixed": get_cfg_float("marketplace_SITE_fixed_cost", 0.00),
            "share": get_cfg_rate("marketplace_SITE_share", 0.00),
        },
        {
            "key": "tiktok",
            "name": "TikTok",
            "commission": get_cfg_rate("marketplace_TIKTOK_commission", 0.00),
            "coupon": get_cfg_rate("marketplace_TIKTOK_coupon", 0.00),
            "freight": get_cfg_rate("marketplace_TIKTOK_freight", 0.00),
            "fixed": get_cfg_float("marketplace_TIKTOK_fixed_cost", 0.00),
            "share": get_cfg_rate("marketplace_TIKTOK_share", 0.00),
        },
    ]
    total_share = sum(ch["share"] for ch in channels_def) or 1.0

    parsed_rules_by_channel: dict = {}
    parsed_freight_rules_by_channel: dict = {}
    if configs:
        aliases = {
            "shopee": "shopee",
            "ml": "mercado_livre",
            "mercado_livre": "mercado_livre",
            "mercadolivre": "mercado_livre",
            "amazon": "amazon",
            "magalu": "magalu",
            "site": "site",
            "tray": "site",
            "tiktok": "tiktok",
        }
        for k, v in configs.items():
            if k.startswith("marketplace_") and k.endswith("_commission_rules") and v:
                mkt_raw = k[len("marketplace_") : -len("_commission_rules")].lower()
                canonical = aliases.get(mkt_raw, mkt_raw)
                try:
                    parsed = json.loads(v) if isinstance(v, str) else v
                    if isinstance(parsed, list):
                        parsed_rules_by_channel[canonical] = parsed
                except Exception:
                    pass
            elif k.startswith("marketplace_") and k.endswith("_freight_rules") and v:
                mkt_raw = k[len("marketplace_") : -len("_freight_rules")].lower()
                canonical = aliases.get(mkt_raw, mkt_raw)
                parsed = parse_freight_rules(v)
                if parsed is not None:
                    parsed_freight_rules_by_channel[canonical] = parsed

    return {
        "cfg_difal": get_cfg_rate("difal_rate", 0.14),
        "cfg_icms_venda": get_cfg_rate("icms_venda_rate", 0.01),
        "cfg_pis_cofins": get_cfg_rate("pis_cofins_rate", 0.0925),
        "channels_def": channels_def,
        "total_share": total_share,
        "parsed_rules_by_channel": parsed_rules_by_channel,
        "parsed_freight_rules_by_channel": parsed_freight_rules_by_channel,
    }


def compute_item_basics(all_items: list, usd_rate: float) -> tuple[float, float, float, float]:
    """Pass 1: cartons, weights, CBM, dual-voltage FOB aggregates, and global totals."""
    global_fob_sum = 0.0
    global_cbm_sum = 0.0
    global_nw_sum = 0.0
    global_payment_sum = 0.0

    for item in all_items:
        if item.quantity_per_carton > 0:
            item.carton_quantity = item.quantity / item.quantity_per_carton
            if item.carton_net_weight > 0:
                item.unit_net_weight = (item.carton_net_weight / item.quantity_per_carton) * 1000
            elif getattr(item, "unit_net_weight", None) is None:
                item.unit_net_weight = 0.0
            if item.carton_gross_weight > 0:
                item.unit_gross_weight = (item.carton_gross_weight / item.quantity_per_carton) * 1000
            elif getattr(item, "unit_gross_weight", None) is None:
                item.unit_gross_weight = 0.0

        if item.carton_length > 0 and item.carton_width > 0 and item.carton_height > 0:
            item.carton_cbm = (item.carton_length * item.carton_width * item.carton_height) / 1_000_000.0
        else:
            item.carton_cbm = 0.0

        item.total_cbm = item.carton_cbm * (item.carton_quantity or 0)
        item.total_net_weight = (
            item.carton_net_weight * (item.carton_quantity or 0)
            if item.carton_net_weight > 0
            else (item.unit_net_weight / 1000) * item.quantity
        )
        item.total_gross_weight = (
            item.carton_gross_weight * (item.carton_quantity or 0)
            if item.carton_gross_weight > 0
            else 0
        )

        if item.voltage_mode == "dual" and item.variants:
            v_qty = sum(v.quantity for v in item.variants)
            v_fob = sum(v.fob_unit_price * v.quantity for v in item.variants)
            if v_qty > 0:
                item.quantity = v_qty
                item.unit_fob = v_fob / v_qty
            item.total_fob = v_fob
        else:
            item.total_fob = round_excel(item.unit_fob * item.quantity, 2)

        item.unit_exw = round_excel(item.unit_fob * 0.30, 2)
        if item.voltage_mode == "dual" and item.variants:
            item.total_exw = sum(
                round_excel(round_excel(v.fob_unit_price * 0.30, 2) * v.quantity, 2)
                for v in item.variants
            )
        else:
            item.total_exw = round_excel(item.unit_exw * item.quantity, 2)

        item.fob_30_percent = round_excel(item.total_fob * 0.30, 2)
        item.fob_70_percent = item.total_fob - item.fob_30_percent
        item.payment_exw = item.total_exw * usd_rate
        item.payment_est = item.total_fob * usd_rate
        item.payment_100_usd = 0.0
        item.total_payment = item.total_fob * usd_rate

        global_fob_sum += item.total_fob
        global_cbm_sum += item.total_cbm
        global_nw_sum += item.total_net_weight
        global_payment_sum += item.total_payment

    return global_fob_sum, global_cbm_sum, global_nw_sum, global_payment_sum


def compute_operation_costs(all_items: list, op, usd_rate: float) -> dict:
    """Resolve operation-wide product shares, freight, insurance, THC, and handling totals."""
    product_totals: dict = {}
    for item in all_items:
        key = item.product_name.strip().lower()
        if key not in product_totals:
            product_totals[key] = {"total_qty": 0, "items": []}
        product_totals[key]["total_qty"] += item.quantity
        product_totals[key]["items"].append(item)

    unique_products_count = len(product_totals) if len(product_totals) > 0 else 1

    item_shares: dict[int, float] = {}
    for data in product_totals.values():
        tot_qty = data["total_qty"]
        for item in data["items"]:
            item_shares[id(item)] = (item.quantity / tot_qty) if tot_qty > 0 else (1.0 / len(data["items"]))

    total_freight_brl = (op.freight_value * usd_rate) if op and op.freight_value else 0.0
    total_insurance_brl = (op.insurance_value * usd_rate) if op and op.insurance_value else 0.0
    total_thc_brl = op.thc_value if op and op.thc_value else 0.0
    total_handling_fees = 0.0
    op_icms_rate = 0.0
    op_extra_cost_brl = 0.0

    if op:
        if not op.siscomex_value:
            op.siscomex_value = calculate_siscomex(unique_products_count)
        if not getattr(op, "merchant_marine_tax", 0) or op.merchant_marine_tax == 0:
            op.merchant_marine_tax = (total_freight_brl + total_insurance_brl) * 0.08

        total_handling_fees = (
            op.freight_agent_fee
            + op.merchant_marine_tax
            + op.storage_fee
            + op.siscomex_value
            + op.customs_broker_fee
            + op.li_licensing_fee
            + getattr(op, "other_customs_expenses", 0.0)
            + getattr(op, "national_transport_cost", 0.0)
        )

        custom_costs = getattr(op, "custom_costs", None) or []
        for cost in custom_costs:
            c_id = cost.get("id")
            if c_id not in _STANDARD_CUSTOM_COST_IDS:
                c_val = float(cost.get("value") or 0.0)
                c_curr = cost.get("currency", "BRL")
                c_cat = cost.get("category", "nacionalizacao")
                cost_brl = c_val * usd_rate if c_curr == "USD" else c_val

                if c_cat == "nacionalizacao":
                    total_handling_fees += cost_brl
                elif c_cat == "outros":
                    op_extra_cost_brl += cost_brl
                elif c_cat == "origem":
                    total_thc_brl += cost_brl

        op_icms_rate = op.icms_fixed_cost / 100.0
        op_extra_cost_brl = (op.extra_cost or 0.0) + getattr(op, "lisa_reception_fee", 0.0)

    total_siscomex_brl = 0.0 if op else calculate_siscomex(unique_products_count)
    return {
        "unique_products_count": unique_products_count,
        "item_shares": item_shares,
        "total_freight_brl": total_freight_brl,
        "total_insurance_brl": total_insurance_brl,
        "total_thc_brl": total_thc_brl,
        "total_handling_fees": total_handling_fees,
        "op_icms_rate": op_icms_rate,
        "op_extra_cost_brl": op_extra_cost_brl,
        "total_siscomex_brl": total_siscomex_brl,
    }


def distribute_import_costs(
    all_items: list,
    op,
    op_costs: dict,
    global_cbm_sum: float,
    global_nw_sum: float,
) -> tuple[float, float]:
    """Pass 2: allocate freight, insurance, DI taxes, handling, and enter-invoice sums."""
    unique_products_count = op_costs["unique_products_count"]
    item_shares = op_costs["item_shares"]
    total_freight_brl = op_costs["total_freight_brl"]
    total_insurance_brl = op_costs["total_insurance_brl"]
    total_handling_fees = op_costs["total_handling_fees"]
    total_siscomex_brl = op_costs["total_siscomex_brl"]

    for item in all_items:
        cbm_ratio = (item.total_cbm / global_cbm_sum) if global_cbm_sum > 0 else 0
        nw_ratio = (item.total_net_weight / global_nw_sum) if global_nw_sum > 0 else 0

        item.freight_cost = total_freight_brl * cbm_ratio
        item.freight_di = total_freight_brl * nw_ratio
        item.insurance_cost = (total_insurance_brl / unique_products_count) * item_shares[id(item)]
        item.insurance_di = total_insurance_brl * nw_ratio
        item.customs_value = item.payment_exw + item.freight_di + item.insurance_di

        item.ii_value = item.customs_value * item.ii_tax_rate
        item.ipi_value = (item.customs_value + item.ii_value) * item.ipi_tax_rate
        item.pis_value = item.customs_value * item.pis_tax_rate
        item.cofins_value = item.customs_value * item.cofins_tax_rate
        item.siscomex_value = (total_siscomex_brl / unique_products_count) * item_shares[id(item)]

        item.di_taxes_value = (
            item.ii_value + item.ipi_value + item.pis_value + item.cofins_value + item.siscomex_value
        )

    global_enter_invoice_sum = 0.0
    for item in all_items:
        nw_ratio = (item.total_net_weight / global_nw_sum) if global_nw_sum > 0 else 0
        item.handling_cost = total_handling_fees * nw_ratio
        item.enter_invoice = item.di_taxes_value + item.handling_cost + item.customs_value
        global_enter_invoice_sum += item.enter_invoice

    cbm_base_to_use = getattr(op, "cbm_base", 0.0) if op and getattr(op, "cbm_base", 0.0) > 0 else global_cbm_sum
    return global_enter_invoice_sum, cbm_base_to_use


def compute_item_profitability_and_variants(
    item,
    op,
    op_costs: dict,
    ch_cfg: dict,
    usd_rate: float,
    definitive_total: float,
    global_cbm_sum: float,
    global_nw_sum: float,
    global_payment_sum: float,
    global_enter_invoice_sum: float,
    cbm_base_to_use: float,
) -> None:
    """Final pass per item: ICMS, channel matrix, weighted mix, CBM analytics, and variants."""
    unique_products_count = op_costs["unique_products_count"]
    item_shares = op_costs["item_shares"]
    total_freight_brl = op_costs["total_freight_brl"]
    total_insurance_brl = op_costs["total_insurance_brl"]
    total_thc_brl = op_costs["total_thc_brl"]
    total_handling_fees = op_costs["total_handling_fees"]
    op_icms_rate = op_costs["op_icms_rate"]
    op_extra_cost_brl = op_costs["op_extra_cost_brl"]

    cfg_difal = ch_cfg["cfg_difal"]
    cfg_icms_venda = ch_cfg["cfg_icms_venda"]
    cfg_pis_cofins = ch_cfg["cfg_pis_cofins"]
    channels_def = ch_cfg["channels_def"]
    total_share = ch_cfg["total_share"]
    parsed_rules_by_channel = ch_cfg["parsed_rules_by_channel"]
    parsed_freight_rules_by_channel = ch_cfg.get("parsed_freight_rules_by_channel") or {}
    item_billed_weight_kg = _resolve_item_billed_weight_kg(item)

    cbm_ratio = (item.total_cbm / global_cbm_sum) if global_cbm_sum > 0 else 0
    nw_ratio = (item.total_net_weight / global_nw_sum) if global_nw_sum > 0 else 0

    item.cbm_percent = cbm_ratio
    item.enter_invoice_percent = (item.enter_invoice / global_enter_invoice_sum) if global_enter_invoice_sum > 0 else 0
    item.payment_percent = (item.total_payment / global_payment_sum) if global_payment_sum > 0 else 0.0
    item.net_weight_percent = nw_ratio

    item.extra_cost = op_extra_cost_brl * item.enter_invoice_percent
    item.total_extra_cost = item.extra_cost

    icms_rate_to_use = op_icms_rate if op_icms_rate > 0 else item.icms_rate
    if 0 < icms_rate_to_use < 1.0:
        item.products_value_brl = item.enter_invoice / (1 - icms_rate_to_use)
        item.icms_value = item.products_value_brl * icms_rate_to_use
    else:
        item.products_value_brl = item.enter_invoice
        item.icms_value = 0.0

    item.thc_cost = total_thc_brl * nw_ratio
    item.coaching_cost = ((op.advisory_fee if op else 0.0) / unique_products_count) * item_shares[id(item)]

    item.total_import_cost = (
        item.total_payment
        + item.di_taxes_value
        + item.handling_cost
        + item.icms_value
        + item.freight_cost
        + item.thc_cost
        + item.insurance_cost
        + item.coaching_cost
    )
    item.real_total_import_cost = item.total_import_cost + item.total_extra_cost
    item.final_total_cost = (
        definitive_total * item.enter_invoice_percent
        if definitive_total > 0
        else item.real_total_import_cost
    )
    item.unit_import_cost = item.final_total_cost / item.quantity if item.quantity > 0 else 0

    if item.voltage_mode == "dual" and item.variants:
        total_qty = sum(v.quantity or 0 for v in item.variants)
        total_sale = sum((v.quantity or 0) * (v.selling_price or 0.0) for v in item.variants)
        if total_qty > 0:
            item.sale_price = round(total_sale / total_qty, 2)

    item.difal_venda_cost = item.sale_price * cfg_difal
    item.difal_cost = item.difal_venda_cost
    item.icms_venda_cost = item.sale_price * cfg_icms_venda
    item.pis_cofins_venda_cost = (item.sale_price - item.difal_venda_cost - item.icms_venda_cost) * cfg_pis_cofins

    if getattr(item, "ipi_acre_cost", None) is not None and item.ipi_acre_cost != 0.0:
        ipi_acre = item.ipi_acre_cost
    else:
        ipi_acre = item.ipi_value / item.quantity if item.quantity > 0 else 0.0

    icms_acre = item.icms_value / item.quantity if item.quantity > 0 else 0
    pis_cofins_acre = (item.pis_value + item.cofins_value) / item.quantity if item.quantity > 0 else 0

    if getattr(item, "inland_freight_cost", None) is not None and item.inland_freight_cost > 0:
        frete_interno_acre = item.inland_freight_cost
    else:
        frete_interno_acre = (item.sale_price * 0.06) * 0.0925
        item.inland_freight_cost = frete_interno_acre

    item.icms_acre_cost = icms_acre
    item.pis_cofins_acre_cost = pis_cofins_acre
    item.ipi_acre_cost = ipi_acre

    if not getattr(item, "our_price", None) or item.our_price == 0:
        ml_freight_rules = parsed_freight_rules_by_channel.get("mercado_livre")
        if ml_freight_rules is not None and item_billed_weight_kg is not None and item.sale_price > 0:
            shipping, _ = _resolve_channel_freight(
                "mercado_livre",
                item.sale_price,
                item_billed_weight_kg,
                0.0,
                parsed_freight_rules_by_channel,
            )
        else:
            gw_g = item.unit_gross_weight or (
                (item.carton_gross_weight / item.quantity_per_carton * 1000) if item.quantity_per_carton > 0 else 0
            )
            if item.sale_price > 79:
                if gw_g < 501:
                    shipping = 26.95
                elif gw_g < 1001:
                    shipping = 29.95
                elif gw_g < 2001:
                    shipping = 34.95
                elif gw_g < 5001:
                    shipping = 42.45
                elif gw_g < 9001:
                    shipping = 55.45
                else:
                    shipping = 79.95
            else:
                shipping = 0.0
        val_op = (item.sale_price - shipping) * 0.9
        mround_val = round(val_op / 5.0) * 5.0
        item.our_price = max(0.0, round(mround_val - 0.1, 2))

    channel_metrics_dict = {}
    for ch in channels_def:
        ckey = ch["key"]
        ch_comm_rate, ch_fixed_fee, ch_pix_subsidy = resolve_channel_commission_rules(
            channel_key=ckey,
            sale_price=item.sale_price,
            parsed_rules_by_channel=parsed_rules_by_channel,
            default_comm_rate=ch["commission"],
            default_fixed_fee=ch["fixed"],
            default_coupon_rate=ch["coupon"],
        )
        c_coupon_rate = ch_pix_subsidy
        c_freight, c_freight_rate = _resolve_channel_freight(
            ckey,
            item.sale_price,
            item_billed_weight_kg,
            ch["freight"],
            parsed_freight_rules_by_channel,
        )

        c_comm = round(item.sale_price * ch_comm_rate, 2)
        c_coupon = round(item.sale_price * c_coupon_rate, 2)

        c_marketplace_total = c_comm + c_coupon + c_freight + ch_fixed_fee
        c_sales_taxes = item.difal_venda_cost + item.icms_venda_cost + item.pis_cofins_venda_cost + c_marketplace_total
        c_unit_final = item.unit_import_cost + c_sales_taxes
        c_markup = (item.sale_price / c_unit_final) if c_unit_final > 0 else 0.0
        c_mc = item.sale_price - c_unit_final
        c_mc_pct = (c_mc / item.sale_price) if item.sale_price > 0 else 0.0
        c_pis_cofins_comm_acre = c_comm * 0.0925
        c_mc_neto = c_mc + icms_acre + pis_cofins_acre + ipi_acre + c_pis_cofins_comm_acre + frete_interno_acre
        c_mc_neto_pct = (c_mc_neto / item.sale_price) if item.sale_price > 0 else 0.0
        c_mc_no_difal = c_mc_neto + item.difal_cost
        c_mc_no_difal_pct = (c_mc_no_difal / item.sale_price) if item.sale_price > 0 else 0.0

        channel_metrics_dict[ckey] = {
            "channel_key": ckey,
            "channel_name": ch["name"],
            "commission_rate": round(ch_comm_rate, 4),
            "coupon_rate": round(c_coupon_rate, 4),
            "freight_rate": round(c_freight_rate, 4),
            "fixed_cost": round(ch_fixed_fee, 2),
            "share": ch["share"],
            "commission_cost": round(c_comm, 2),
            "coupon_cost": round(c_coupon, 2),
            "freight_cost": round(c_freight, 2),
            "total_channel_cost": round(c_marketplace_total, 2),
            "sales_taxes_unit": round(c_sales_taxes, 2),
            "unit_final_cost": round(c_unit_final, 2),
            "markup": round(c_markup, 4),
            "margin_contribution": round(c_mc, 2),
            "margin_contribution_percent": round(c_mc_pct, 4),
            "margin_net": round(c_mc_neto, 2),
            "margin_net_percent": round(c_mc_neto_pct, 4),
            "margin_no_difal": round(c_mc_no_difal, 2),
            "margin_no_difal_percent": round(c_mc_no_difal_pct, 4),
        }

    w_comm = sum(channel_metrics_dict[ch["key"]]["commission_cost"] * (ch["share"] / total_share) for ch in channels_def)
    w_coupon = sum(channel_metrics_dict[ch["key"]]["coupon_cost"] * (ch["share"] / total_share) for ch in channels_def)
    w_freight = sum(channel_metrics_dict[ch["key"]]["freight_cost"] * (ch["share"] / total_share) for ch in channels_def)
    w_fixed = sum(channel_metrics_dict[ch["key"]]["fixed_cost"] * (ch["share"] / total_share) for ch in channels_def)
    w_marketplace_total = w_comm + w_coupon + w_freight + w_fixed
    w_sales_taxes = item.difal_venda_cost + item.icms_venda_cost + item.pis_cofins_venda_cost + w_marketplace_total
    w_unit_final = item.unit_import_cost + w_sales_taxes
    w_markup = (item.sale_price / w_unit_final) if w_unit_final > 0 else 0.0
    w_mc = item.sale_price - w_unit_final
    w_mc_pct = (w_mc / item.sale_price) if item.sale_price > 0 else 0.0
    w_pis_cofins_comm_acre = w_comm * 0.0925
    w_mc_neto = w_mc + icms_acre + pis_cofins_acre + ipi_acre + w_pis_cofins_comm_acre + frete_interno_acre
    w_mc_neto_pct = (w_mc_neto / item.sale_price) if item.sale_price > 0 else 0.0
    w_mc_no_difal = w_mc_neto + item.difal_cost
    w_mc_no_difal_pct = (w_mc_no_difal / item.sale_price) if item.sale_price > 0 else 0.0

    ponderado_comm_rate = sum(channel_metrics_dict[ch["key"]]["commission_rate"] * (ch["share"] / total_share) for ch in channels_def)
    ponderado_coupon_rate = sum(channel_metrics_dict[ch["key"]]["coupon_rate"] * (ch["share"] / total_share) for ch in channels_def)
    ponderado_freight_rate = sum(channel_metrics_dict[ch["key"]]["freight_rate"] * (ch["share"] / total_share) for ch in channels_def)
    ponderado_fixed_cost = sum(channel_metrics_dict[ch["key"]]["fixed_cost"] * (ch["share"] / total_share) for ch in channels_def)

    channel_metrics_dict["ponderado"] = {
        "channel_key": "ponderado",
        "channel_name": "Mix Ponderado",
        "commission_rate": round(ponderado_comm_rate, 4),
        "coupon_rate": round(ponderado_coupon_rate, 4),
        "freight_rate": round(ponderado_freight_rate, 4),
        "fixed_cost": round(ponderado_fixed_cost, 2),
        "share": 1.0,
        "commission_cost": round(w_comm, 2),
        "coupon_cost": round(w_coupon, 2),
        "freight_cost": round(w_freight, 2),
        "total_channel_cost": round(w_marketplace_total, 2),
        "sales_taxes_unit": round(w_sales_taxes, 2),
        "unit_final_cost": round(w_unit_final, 2),
        "markup": round(w_markup, 4),
        "margin_contribution": round(w_mc, 2),
        "margin_contribution_percent": round(w_mc_pct, 4),
        "margin_net": round(w_mc_neto, 2),
        "margin_net_percent": round(w_mc_neto_pct, 4),
        "margin_no_difal": round(w_mc_no_difal, 2),
        "margin_no_difal_percent": round(w_mc_no_difal_pct, 4),
    }

    item.channel_metrics = channel_metrics_dict

    shopee_m = channel_metrics_dict["shopee"]
    item.shopee_cost = shopee_m["commission_cost"]
    item.shopee_coupon_cost = shopee_m["coupon_cost"]
    item.shopee_fixed_cost = shopee_m["fixed_cost"]
    item.other_sales_cost = shopee_m["fixed_cost"]
    item.pis_cofins_shopee_cost = shopee_m["commission_cost"] * 0.0925
    pis_cofins_venda_shopee_acre = w_pis_cofins_comm_acre

    item.unit_final_cost = round(w_unit_final, 2)
    item.markup = round(w_markup, 4)
    item.margin_contribution = round(w_mc, 2)
    item.margin_contribution_percent = round(w_mc_pct, 4)
    item.margin_net = round(w_mc_neto, 2)
    item.margin_net_percent = round(w_mc_neto_pct, 4)
    item.margin_no_difal = round(w_mc_no_difal, 2)
    item.margin_no_difal_percent = round(w_mc_no_difal_pct, 4)

    cbm_ratio_base = (item.total_cbm / cbm_base_to_use) if cbm_base_to_use > 0 else 0.0
    cbm_ratio_100 = (item.total_cbm / global_cbm_sum) if global_cbm_sum > 0 else 0.0
    icms_rate_cbm = op_icms_rate if op_icms_rate > 0 else item.icms_rate

    item.enter_invoice_cbm_percent = cbm_ratio_base

    cv_cbm_100 = item.payment_exw + (cbm_ratio_100 * total_freight_brl) + (cbm_ratio_100 * total_insurance_brl)
    ii_cbm_100 = item.ii_tax_rate * cv_cbm_100
    ipi_cbm_100 = item.ipi_tax_rate * (cv_cbm_100 + ii_cbm_100)
    pis_cbm_100 = item.pis_tax_rate * cv_cbm_100
    cofins_cbm_100 = item.cofins_tax_rate * cv_cbm_100
    enter_cbm_100 = (
        cv_cbm_100
        + ii_cbm_100
        + ipi_cbm_100
        + pis_cbm_100
        + cofins_cbm_100
        + item.siscomex_value
        + (cbm_ratio_100 * total_handling_fees)
        + (cbm_ratio_100 * total_thc_brl)
    )
    icms_cbm_100 = (enter_cbm_100 / (1.0 - icms_rate_cbm) * icms_rate_cbm) if 0 < icms_rate_cbm < 1.0 else 0.0
    item.recup_impostos_cbm = (
        ((icms_cbm_100 + pis_cbm_100 + cofins_cbm_100) / item.quantity) + ipi_acre
        if item.quantity > 0
        else 0.0
    )

    frete_cbm_base = cbm_ratio_base * total_freight_brl
    seguro_cbm_base = cbm_ratio_base * total_insurance_brl
    thc_cbm_base = cbm_ratio_base * total_thc_brl
    siscomex_cbm_base = 0.0
    handling_cbm_base = cbm_ratio_base * total_handling_fees
    extra_cbm_base = cbm_ratio_base * op_extra_cost_brl
    coaching_cbm_base = cbm_ratio_base * (op.advisory_fee if op else 0.0)

    fob_total_cbm = item.unit_fob * item.quantity * usd_rate
    cv_cbm_base = fob_total_cbm + frete_cbm_base + seguro_cbm_base
    ii_cbm_base = item.ii_tax_rate * cv_cbm_base
    ipi_cbm_base = item.ipi_tax_rate * (cv_cbm_base + ii_cbm_base)
    pis_cbm_base = item.pis_tax_rate * cv_cbm_base
    cofins_cbm_base = item.cofins_tax_rate * cv_cbm_base
    di_taxes_cbm_base = ii_cbm_base + ipi_cbm_base + pis_cbm_base + cofins_cbm_base + siscomex_cbm_base
    enter_cbm_base = cv_cbm_base + di_taxes_cbm_base + handling_cbm_base
    icms_cbm_base = (enter_cbm_base / (1.0 - icms_rate_cbm) * icms_rate_cbm) if 0 < icms_rate_cbm < 1.0 else 0.0

    custo_import_cbm_total_base = (
        fob_total_cbm
        + frete_cbm_base
        + seguro_cbm_base
        + thc_cbm_base
        + siscomex_cbm_base
        + handling_cbm_base
        + extra_cbm_base
        + coaching_cbm_base
        + ii_cbm_base
        + ipi_cbm_base
        + pis_cbm_base
        + cofins_cbm_base
        + icms_cbm_base
    )

    if definitive_total > 0:
        item.unit_import_cost_cbm = (item.enter_invoice_cbm_percent * definitive_total) / item.quantity if item.quantity > 0 else 0.0
    else:
        item.unit_import_cost_cbm = custo_import_cbm_total_base / item.quantity if item.quantity > 0 else 0.0

    recup_unit_cbm_base = (icms_cbm_base + pis_cbm_base + cofins_cbm_base + ipi_cbm_base) / item.quantity if item.quantity > 0 else 0.0
    sales_taxes_unit = w_sales_taxes

    if item.sale_price > 0:
        item.mc_cbm_com_difal_percent = (
            item.sale_price
            - ((custo_import_cbm_total_base / item.quantity if item.quantity > 0 else 0.0) + sales_taxes_unit)
            + recup_unit_cbm_base
            + pis_cofins_venda_shopee_acre
            + frete_interno_acre
        ) / item.sale_price
        item.mc_cbm_sem_difal_percent = item.mc_cbm_com_difal_percent + (item.difal_venda_cost / item.sale_price)
        item.mc_sem_prejuizo_percent = 0.0
    else:
        item.mc_cbm_com_difal_percent = 0.0
        item.mc_cbm_sem_difal_percent = 0.0
        item.mc_sem_prejuizo_percent = 0.0

    for ckey, cm in channel_metrics_dict.items():
        if ckey == "ponderado":
            cm["mc_cbm_sem_difal_percent"] = round(item.mc_cbm_sem_difal_percent, 4)
        else:
            c_st = cm.get("sales_taxes_unit", 0.0)
            c_comm_cost = cm.get("commission_cost", 0.0)
            if item.sale_price > 0:
                c_cbm_com_difal = (
                    item.sale_price
                    - ((custo_import_cbm_total_base / item.quantity if item.quantity > 0 else 0.0) + c_st)
                    + recup_unit_cbm_base
                    + (c_comm_cost * 0.0925)
                    + frete_interno_acre
                ) / item.sale_price
                cm["mc_cbm_sem_difal_percent"] = round(c_cbm_com_difal + (item.difal_venda_cost / item.sale_price), 4)
            else:
                cm["mc_cbm_sem_difal_percent"] = 0.0

    if getattr(item, "variants", None):
        _compute_variant_margins(
            item=item,
            ch_cfg=ch_cfg,
            usd_rate=usd_rate,
            icms_acre=icms_acre,
            pis_cofins_acre=pis_cofins_acre,
        )


def _compute_variant_margins(
    *,
    item,
    ch_cfg: dict,
    usd_rate: float,
    icms_acre: float,
    pis_cofins_acre: float,
) -> None:
    cfg_difal = ch_cfg["cfg_difal"]
    cfg_icms_venda = ch_cfg["cfg_icms_venda"]
    cfg_pis_cofins = ch_cfg["cfg_pis_cofins"]
    channels_def = ch_cfg["channels_def"]
    total_share = ch_cfg["total_share"]
    parsed_rules_by_channel = ch_cfg["parsed_rules_by_channel"]
    parsed_freight_rules_by_channel = ch_cfg.get("parsed_freight_rules_by_channel") or {}
    item_billed_weight_kg = _resolve_item_billed_weight_kg(item)

    for v in item.variants:
        if (not v.fob_unit_price or v.fob_unit_price <= 0) and item.unit_fob > 0:
            v.fob_unit_price = item.unit_fob
        if (not v.selling_price or v.selling_price <= 0) and item.sale_price > 0:
            v.selling_price = item.sale_price
        if (not v.quantity or v.quantity <= 0) and item.quantity > 0:
            v.quantity = item.quantity

        non_fob_total_cost = item.final_total_cost - (item.total_fob * usd_rate)
        v_unit_non_fob = non_fob_total_cost / item.quantity if item.quantity > 0 else 0
        v_fob = v.fob_unit_price if (v.fob_unit_price and v.fob_unit_price > 0) else item.unit_fob
        v.unit_import_cost = (v_fob * usd_rate) + v_unit_non_fob
        v_price = v.selling_price if (v.selling_price and v.selling_price > 0) else item.sale_price
        v_difal_venda_cost = v_price * cfg_difal
        try:
            v.difal_cost = v_difal_venda_cost
        except (AttributeError, ValueError):
            pass
        v_icms_venda_cost = v_price * cfg_icms_venda
        v_pis_cofins_venda_cost = (v_price - v_difal_venda_cost - v_icms_venda_cost) * cfg_pis_cofins
        if getattr(v, "inland_freight_cost", None) is not None and v.inland_freight_cost > 0:
            v_inland_freight_cost = v.inland_freight_cost
        else:
            v_inland_freight_cost = (v_price * 0.06) * 0.0925
            try:
                v.inland_freight_cost = v_inland_freight_cost
            except (AttributeError, ValueError):
                pass

        v_channel_metrics = {}
        for ch in channels_def:
            v_ckey = ch["key"]
            v_comm_rate, v_fixed_fee, v_pix_sub = resolve_channel_commission_rules(
                channel_key=v_ckey,
                sale_price=v_price,
                parsed_rules_by_channel=parsed_rules_by_channel,
                default_comm_rate=ch["commission"],
                default_fixed_fee=ch["fixed"],
                default_coupon_rate=ch["coupon"],
            )
            v_c_comm = round(v_price * v_comm_rate, 2)
            v_c_coupon_rate = v_pix_sub
            v_c_coupon = round(v_price * v_c_coupon_rate, 2)
            v_c_freight, v_c_freight_rate = _resolve_channel_freight(
                v_ckey,
                v_price,
                item_billed_weight_kg,
                ch["freight"],
                parsed_freight_rules_by_channel,
            )
            v_c_fixed = v_fixed_fee

            v_channel_metrics[v_ckey] = {
                "commission_rate": round(v_comm_rate, 4),
                "coupon_rate": round(v_c_coupon_rate, 4),
                "freight_rate": round(v_c_freight_rate, 4),
                "commission_cost": v_c_comm,
                "coupon_cost": v_c_coupon,
                "freight_cost": v_c_freight,
                "fixed_cost": v_c_fixed,
            }

        try:
            shopee_vm = v_channel_metrics.get("shopee", {})
            v.shopee_cost = shopee_vm.get("commission_cost", 0.0)
            v.shopee_coupon_cost = shopee_vm.get("coupon_cost", 0.0)
            v.shopee_fixed_cost = shopee_vm.get("fixed_cost", 0.0)
            v.other_sales_cost = shopee_vm.get("fixed_cost", 0.0)
        except (AttributeError, ValueError):
            pass

        v_w_comm = sum(v_channel_metrics[ch["key"]]["commission_cost"] * (ch["share"] / total_share) for ch in channels_def)
        v_w_coupon = sum(v_channel_metrics[ch["key"]]["coupon_cost"] * (ch["share"] / total_share) for ch in channels_def)
        v_w_freight = sum(v_channel_metrics[ch["key"]]["freight_cost"] * (ch["share"] / total_share) for ch in channels_def)
        v_w_fixed = sum(v_channel_metrics[ch["key"]]["fixed_cost"] * (ch["share"] / total_share) for ch in channels_def)
        v_w_marketplace_total = v_w_comm + v_w_coupon + v_w_freight + v_w_fixed

        v_sales_taxes_unit = v_difal_venda_cost + v_icms_venda_cost + v_pis_cofins_venda_cost + v_w_marketplace_total
        v.unit_final_cost = v.unit_import_cost + v_sales_taxes_unit
        v.margin_contribution = v_price - v.unit_final_cost
        v.margin_contribution_percent = v.margin_contribution / v_price if v_price > 0 else 0
        v_pis_cofins_venda_comm_acre = v_w_comm * 0.0925
        v_frete_interno_acre = v_inland_freight_cost

        if getattr(v, "ipi_acre_cost", None) is not None and v.ipi_acre_cost != 0.0:
            v_ipi_acre = v.ipi_acre_cost
        else:
            v_ipi_acre = item.ipi_value / item.quantity if item.quantity > 0 else 0.0

        v.margin_net = (
            v.margin_contribution
            + icms_acre
            + pis_cofins_acre
            + v_pis_cofins_venda_comm_acre
            + v_frete_interno_acre
            + v_ipi_acre
        )
        v.margin_net_percent = v.margin_net / v_price if v_price > 0 else 0
        v.margin_no_difal = v.margin_net + v_difal_venda_cost
        v.margin_no_difal_percent = v.margin_no_difal / v_price if v_price > 0 else 0
