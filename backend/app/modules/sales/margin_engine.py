"""
Margin Engine - Centralized Financial & Margin Calculations
============================================================
Single source of truth for margin, commission, freight, tax, and logistics
calculations across all sales analytics endpoints.
"""

from dataclasses import dataclass
from functools import lru_cache
import json
from typing import Any, Dict, Optional, Tuple
from sqlalchemy import and_, func
from app.modules.sales.models import Sale

DEFAULT_TAX_PERCENT: float = 8.5
DEFAULT_MARKETPLACE_DIFAL_PERCENT: Dict[str, float] = {
    "SHOPEE": 1.0,
    "ML": 1.5,
}
DEFAULT_MARKETPLACE_COMMISSION_PERCENT: Dict[str, float] = {
    "ML": 16.0,
    "SHOPEE": 18.0,
    "AMAZON": 13.0,
    "MAGALU": 13.0,
    "SITE": 5.0,
    "TIKTOK": 10.0,
}
DEFAULT_STATE_DIFAL_PERCENT: Dict[str, float] = {
    "PE": 5.0,
}
DEFAULT_ML_FREIGHT_RULES: Dict[str, Any] = {
    "priceTiers": [
        {"minPrice": 79.0, "maxPrice": 99.99, "label": "R$79-99,99"},
        {"minPrice": 100.0, "maxPrice": 119.99, "label": "R$100-119,99"},
        {"minPrice": 120.0, "maxPrice": 149.99, "label": "R$120-149,99"},
        {"minPrice": 150.0, "maxPrice": 199.99, "label": "R$150-199,99"},
        {"minPrice": 200.0, "maxPrice": None, "label": "R$200+"},
    ],
    "weightRows": [
        {"minWeightKg": 0.0, "values": [12.35, 14.35, 16.45, 18.45, 20.95]},
        {"minWeightKg": 0.3, "values": [13.25, 15.45, 17.65, 19.85, 22.55]},
        {"minWeightKg": 0.5, "values": [13.85, 16.15, 18.45, 20.75, 23.65]},
        {"minWeightKg": 1.0, "values": [14.15, 16.45, 18.85, 21.15, 24.65]},
        {"minWeightKg": 1.5, "values": [14.45, 16.85, 19.25, 21.65, 24.65]},
        {"minWeightKg": 2.0, "values": [15.75, 18.35, 21.05, 23.65, 26.25]},
        {"minWeightKg": 3.0, "values": [17.05, 19.85, 22.65, 25.55, 28.35]},
        {"minWeightKg": 4.0, "values": [18.45, 21.55, 24.65, 27.75, 30.75]},
        {"minWeightKg": 5.0, "values": [25.45, 28.55, 32.65, 35.75, 39.75]},
        {"minWeightKg": 6.0, "values": [27.05, 31.05, 36.05, 40.05, 44.05]},
        {"minWeightKg": 7.0, "values": [28.85, 33.65, 38.45, 43.25, 48.05]},
        {"minWeightKg": 8.0, "values": [29.65, 34.55, 39.55, 44.45, 49.35]},
        {"minWeightKg": 9.0, "values": [41.25, 48.05, 54.95, 61.75, 68.65]},
        {"minWeightKg": 11.0, "values": [42.15, 49.25, 56.25, 63.25, 70.25]},
        {"minWeightKg": 13.0, "values": [45.05, 52.45, 59.95, 67.45, 74.95]},
        {"minWeightKg": 15.0, "values": [48.55, 56.05, 63.55, 70.75, 78.65]},
        {"minWeightKg": 17.0, "values": [54.75, 63.85, 72.95, 82.05, 91.15]},
        {"minWeightKg": 20.0, "values": [64.05, 75.05, 84.75, 95.35, 105.95]},
        {"minWeightKg": 25.0, "values": [65.95, 75.45, 85.55, 96.25, 106.95]},
        {"minWeightKg": 30.0, "values": [67.75, 78.95, 88.95, 99.15, 107.05]},
    ],
}

FINANCIAL_CONFIG_DEFAULTS: Dict[str, float] = {
    "tax_percent": DEFAULT_TAX_PERCENT,
    **{f"marketplace_{ch}_difal": val for ch, val in DEFAULT_MARKETPLACE_DIFAL_PERCENT.items()},
    **{f"state_{uf}_difal": val for uf, val in DEFAULT_STATE_DIFAL_PERCENT.items()},
}

# Maps raw ERP channel names (after uppercase + strip) to the config key prefix
# e.g. "MERCADO LIVRE" -> "ML" so we look up marketplace_ML_commission, marketplace_ML_freight
CHANNEL_CONFIG_MAP: Dict[str, str] = {
    "MERCADO LIVRE": "ML",
    "MERCADO_LIVRE": "ML",
    "MERCADO": "ML",
    "MERCADOLIVRE": "ML",
    "ML ADS": "ML",
    "MERCADO LIVRE ADS": "ML",
    "SITE": "SITE",
    "SITE NOVO ON": "SITE",
    "SITE NOVOON": "SITE",
    "TRAY": "SITE",
    "TIK TOK": "TIKTOK",
    "TIKTOK SHOP": "TIKTOK",
    "TIK TOK SHOP": "TIKTOK",
    "TIKTOK ANIMO SHOP": "TIKTOK",
    "TIKTOK NOVOON": "TIKTOK",
}

EXCLUDED_SALE_STATUSES = (
    "REFUNDED",
    "REEMBOLSADO",
    "REEMBOLSADA",
    "CANCELED",
    "CANCELLED",
    "CANCELADO",
    "CANCELADA",
    "RETURNED",
    "DEVOLVIDO",
    "DEVOLVIDA",
    "ESTORNADO",
    "ESTORNADA",
    "NOTFOUND",
    "TO_CONFIRM",
)

EXCLUDED_SALE_STATUS_TOKENS = (
    "CANCEL",
    "REFUND",
    "REEMBOLS",
    "RETURN",
    "DEVOLV",
    "ESTORN",
)


def is_sale_status_valid(status: Optional[str]) -> bool:
    """Return True when a sale status is not cancelled, refunded, or returned."""
    normalized = (status or "").strip().upper()
    if normalized in EXCLUDED_SALE_STATUSES:
        return False
    return not any(token in normalized for token in EXCLUDED_SALE_STATUS_TOKENS)


def is_valid_sale_status():
    """Returns SQLAlchemy condition to exclude cancelled, refunded, returned or invalid sales."""
    normalized_status = func.upper(func.trim(func.coalesce(Sale.status, "")))
    return and_(
        normalized_status.notin_(EXCLUDED_SALE_STATUSES),
        *(normalized_status.not_like(f"%{token}%") for token in EXCLUDED_SALE_STATUS_TOKENS),
    )


# Backward compatibility alias
_is_valid_sale_status = is_valid_sale_status


def normalize_channel_for_config(raw_channel: str) -> str:
    """Return the config-key version of a channel name.
    E.g. 'MERCADO LIVRE' -> 'ML', 'TIKTOK NOVOON' -> 'TIKTOK', 'SHOPEE ANIMO SHOP' -> 'SHOPEE'."""
    if not raw_channel:
        return raw_channel
    clean = (
        raw_channel.strip()
        .upper()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "")
        .strip()
    )
    if clean in CHANNEL_CONFIG_MAP:
        return CHANNEL_CONFIG_MAP[clean]
    if clean.startswith("TIKTOK") or clean.startswith("TIK TOK"):
        return "TIKTOK"
    if clean.startswith("MERCADO LIVRE") or clean.startswith("MERCADOLIVRE") or clean.startswith("MERCADO_LIVRE"):
        return "ML"
    if clean.startswith("SHOPEE"):
        return "SHOPEE"
    if clean.startswith("MAGALU") or clean.startswith("MAGAZINE"):
        return "MAGALU"
    if clean.startswith("AMAZON"):
        return "AMAZON"
    return CHANNEL_CONFIG_MAP.get(raw_channel, clean or raw_channel)


@lru_cache(maxsize=128)
def _parse_commission_rules_cached(rules_str: str) -> Optional[Tuple[Dict[str, Any], ...]]:
    try:
        rules = json.loads(rules_str)
    except Exception:
        return None
    if not isinstance(rules, list):
        return None
    return tuple(rule for rule in rules if isinstance(rule, dict))


def _find_matching_commission_rule(
    price: float, channel_name: str, configs: Dict[str, Any]
) -> Optional[Dict[str, Any]]:
    """
    Finds the raw commission rule dict matching a channel and unit price, or None.
    """
    config_ch = normalize_channel_for_config(channel_name)
    rules_str = configs.get(f"marketplace_{config_ch}_commission_rules")
    if not rules_str or not isinstance(rules_str, str):
        return None

    rules = _parse_commission_rules_cached(rules_str)
    if not rules:
        return None
    try:
        for rule in rules:
            min_price = rule.get("minPrice")
            max_price = rule.get("maxPrice")

            above_min = min_price is None or price >= float(min_price)
            below_max = max_price is None or price <= float(max_price)

            if above_min and below_max:
                return rule
    except Exception:
        return None

    return None


def resolve_commission_rule(
    price: float, channel_name: str, configs: Dict[str, Any]
) -> Tuple[float, float, float]:
    """
    Finds matching commission rule (percent, fixed_fee, pix_subsidy_percent)
    from configs for a given channel and unit price.
    """
    config_ch = normalize_channel_for_config(channel_name)
    applied_rule = _find_matching_commission_rule(price, channel_name, configs)

    if applied_rule:
        commission_percent = float(applied_rule.get("percent", 0.0))
        fixed_fee = float(applied_rule.get("fixedFee", 0.0))
        pix_subsidy_percent = float(applied_rule.get("pixSubsidyPercent", 0.0))
    else:
        commission_percent = float(
            configs.get(
                f"marketplace_{config_ch}_commission",
                configs.get("commission_percent", 0.0),
            )
        )
        fixed_fee = 0.0
        pix_subsidy_percent = 0.0

    return commission_percent, fixed_fee, pix_subsidy_percent


def resolve_commission(
    unit_price: float,
    quantity: float,
    channel_name: str,
    configs: Dict[str, Any],
    real_commission: Optional[float] = None,
) -> float:
    """
    Resolves commission amount for an item based on unit price, quantity, and channel rules.
    If real_commission is explicitly provided, it takes precedence.
    """
    if real_commission is not None:
        return abs(float(real_commission))

    if unit_price <= 0 or quantity <= 0:
        return 0.0

    commission_percent, fixed_fee, pix_subsidy_percent = resolve_commission_rule(
        unit_price, channel_name, configs
    )

    unit_commission = (
        (unit_price * (commission_percent / 100.0))
        + fixed_fee
        + (unit_price * (pix_subsidy_percent / 100.0))
    )
    return unit_commission * quantity


def resolve_erp_subsidy_credit(
    item_total: float,
    channel_name: str,
    configs: Dict[str, Any],
    real_commission: Optional[float] = None,
    unit_price: Optional[float] = None,
) -> float:
    """
    Returns the ERP subsidy credit (in currency) for realized ERP sales when
    real_commission is not consolidated yet. Uses the matching price-bracket
    `erpSubsidyPercent` when defined, falling back to `marketplace_<CH>_erp_subsidy`.
    Ignored once consolidated and never applied to target-price simulators.
    """
    if real_commission is not None or item_total <= 0:
        return 0.0

    raw_rate = None
    if unit_price is not None and unit_price > 0:
        applied_rule = _find_matching_commission_rule(unit_price, channel_name, configs)
        if applied_rule is not None and applied_rule.get("erpSubsidyPercent") is not None:
            raw_rate = applied_rule.get("erpSubsidyPercent")

    if raw_rate is None:
        config_ch = normalize_channel_for_config(channel_name)
        raw_rate = configs.get(f"marketplace_{config_ch}_erp_subsidy", 0.0)

    try:
        subsidy_pct = max(0.0, float(raw_rate if raw_rate is not None else 0.0))
    except (TypeError, ValueError):
        return 0.0

    if subsidy_pct <= 0.0:
        return 0.0

    return item_total * (subsidy_pct / 100.0)


def resolve_billed_weight_kg(
    weight_kg: Optional[float],
    length_cm: Optional[float] = None,
    width_cm: Optional[float] = None,
    height_cm: Optional[float] = None,
) -> Optional[float]:
    """
    Resolve effective ML billed weight in kg.
    When all dimensions (cm) are present and cubic weight (L*W*H/6000) >= 5 kg,
    ML charges max(physical, cubic). Otherwise uses physical weight.
    """
    physical = _safe_float(weight_kg, 0.0)
    length = _safe_float(length_cm, 0.0)
    width = _safe_float(width_cm, 0.0)
    height = _safe_float(height_cm, 0.0)

    if length > 0 and width > 0 and height > 0:
        cubic = (length * width * height) / 6000.0
        if cubic >= 5.0:
            return round(max(physical, cubic), 4)

    return physical if physical > 0 else None


@lru_cache(maxsize=64)
def _parse_freight_rules_cached(
    raw_rules: str,
) -> Optional[Tuple[Tuple[Any, ...], Tuple[Any, ...]]]:
    try:
        parsed = json.loads(raw_rules)
        if not isinstance(parsed, dict):
            return None
        price_tiers = parsed.get("priceTiers")
        weight_rows = parsed.get("weightRows")
        if not isinstance(price_tiers, list) or not isinstance(weight_rows, list):
            return None
        if not price_tiers or not weight_rows:
            return None
        sorted_tiers = tuple(
            sorted(price_tiers, key=lambda t: _safe_float(t.get("minPrice"), 0.0))
        )
        sorted_rows = tuple(
            sorted(weight_rows, key=lambda r: _safe_float(r.get("minWeightKg"), 0.0))
        )
    except Exception:
        return None
    return sorted_tiers, sorted_rows


def parse_freight_rules(raw_rules: Any) -> Optional[Dict[str, Any]]:
    """Parse JSON or dict marketplace freight rules (priceTiers × weightRows)."""
    if not raw_rules:
        return None
    if isinstance(raw_rules, str):
        cached = _parse_freight_rules_cached(raw_rules)
        if cached is None:
            return None
        price_tiers, weight_rows = cached
        return {"priceTiers": list(price_tiers), "weightRows": list(weight_rows)}
    parsed = raw_rules
    if not isinstance(parsed, dict):
        return None
    price_tiers = parsed.get("priceTiers")
    weight_rows = parsed.get("weightRows")
    if not isinstance(price_tiers, list) or not isinstance(weight_rows, list):
        return None
    if not price_tiers or not weight_rows:
        return None
    return parsed


def resolve_freight_rule_amount(
    unit_price: float,
    weight_kg: Optional[float],
    channel_name: str,
    configs: Dict[str, Any],
) -> Optional[float]:
    """
    Look up per-unit fixed freight (R$) from marketplace weight × price-tier matrix.
    Returns:
      - float (>= 0) when freight rules apply and product weight is known
        (0.0 when unit_price is below the first tier minPrice, e.g. < R$ 79)
      - None when channel has no freight rules or weight is unknown (> fallback to %).
    """
    if weight_kg is None or weight_kg <= 0 or unit_price <= 0:
        return None

    config_ch = normalize_channel_for_config(channel_name)
    raw_rules = configs.get(f"marketplace_{config_ch}_freight_rules")
    if isinstance(raw_rules, str):
        cached = _parse_freight_rules_cached(raw_rules)
        if cached is None:
            return None
        price_tiers, weight_rows = cached
    else:
        parsed = parse_freight_rules(raw_rules)
        if parsed is None:
            return None
        price_tiers = sorted(
            parsed["priceTiers"],
            key=lambda t: _safe_float(t.get("minPrice"), 0.0),
        )
        weight_rows = sorted(
            parsed["weightRows"],
            key=lambda r: _safe_float(r.get("minWeightKg"), 0.0),
        )
    if not price_tiers or not weight_rows:
        return None

    first_min_price = _safe_float(price_tiers[0].get("minPrice"), 0.0)
    if unit_price < first_min_price:
        return 0.0

    tier_idx = 0
    for idx, tier in enumerate(price_tiers):
        if unit_price >= _safe_float(tier.get("minPrice"), 0.0):
            tier_idx = idx
        else:
            break

    matched_row = weight_rows[0]
    for row in weight_rows:
        if weight_kg >= _safe_float(row.get("minWeightKg"), 0.0):
            matched_row = row
        else:
            break

    values = matched_row.get("values") or []
    if tier_idx >= len(values):
        return None
    return _safe_float(values[tier_idx], 0.0)


def resolve_freight(
    item_total: float,
    revenue_ratio: float,
    configs: Dict[str, Any],
    channel_name: str,
    real_freight: Optional[float] = None,
    use_raw: bool = False,
    unit_price: Optional[float] = None,
    quantity: float = 1.0,
    weight_kg: Optional[float] = None,
) -> float:
    """
    Resolves freight cost for an item.
    Priority:
      1. Real order freight (proportional by revenue_ratio) when available and not raw.
      2. Fixed weight × price-tier rule (per unit × quantity) when rules & product weight exist.
      3. Channel percentage fallback (`marketplace_<ch>_freight`).
    """
    config_ch = normalize_channel_for_config(channel_name)
    freight_rate = (
        float(
            configs.get(
                f"marketplace_{config_ch}_freight",
                configs.get("freight_percent", 0.0),
            )
        )
        / 100.0
    )

    if not use_raw and real_freight is not None:
        return abs(float(real_freight)) * revenue_ratio

    if weight_kg is not None and weight_kg > 0:
        eff_qty = float(quantity or 0.0)
        eff_unit_price = (
            float(unit_price)
            if unit_price is not None
            else (item_total / eff_qty if eff_qty > 0 else float(item_total or 0.0))
        )
        rule_unit_freight = resolve_freight_rule_amount(
            eff_unit_price, weight_kg, config_ch, configs
        )
        if rule_unit_freight is not None:
            return rule_unit_freight * (eff_qty if eff_qty > 0 else 1.0)

    return item_total * freight_rate


def resolve_logistics(
    revenue_ratio: float, quantity: float, configs: Dict[str, Any]
) -> float:
    """
    Logistics cost: (fixed_per_order * proportional_revenue) + (fixed_per_item * quantity).
    """
    order_fixed = float(configs.get("logistics_fixed_per_order", 0.0))
    item_fixed = float(configs.get("logistics_fixed_per_item", 0.0))
    return (order_fixed * revenue_ratio) + (item_fixed * quantity)


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value if value is not None else default)
    except (TypeError, ValueError):
        return default


def lookup_sku_metric(
    mapping: Dict[str, float],
    code: Optional[str],
    sku_to_material_id: Optional[Dict[str, str]] = None,
    default: Optional[float] = None,
) -> Optional[float]:
    """Look up a SKU-indexed metric (e.g. billed weight or tax credit) with material_id fallback."""
    clean_code = str(code or "").strip()
    if clean_code:
        if clean_code in mapping:
            return mapping[clean_code]
        if sku_to_material_id:
            mat_id = sku_to_material_id.get(clean_code)
            if mat_id and mat_id in mapping:
                return mapping[mat_id]
    return default


def resolve_tax_breakdown(
    configs: Dict[str, Any],
    channel_name: Optional[str] = None,
    uf: Optional[str] = None,
    include_state_difal: bool = True,
) -> Tuple[float, float, float, float]:
    """
    Resolve managerial tax percentage components (in percentage points):
    (base_tax_pct, channel_difal_pct, state_difal_pct, total_tax_pct).
    Channel DIFAL and state DIFAL stack additively on top of base tax_percent.
    """
    base_tax_pct = _safe_float(configs.get("tax_percent"), 0.0)

    channel_difal_pct = 0.0
    if channel_name:
        config_ch = normalize_channel_for_config(channel_name)
        channel_difal_pct = _safe_float(
            configs.get(
                f"marketplace_{config_ch}_difal",
                configs.get(f"marketplace_{channel_name.strip().upper()}_difal", 0.0),
            ),
            0.0,
        )

    state_difal_pct = 0.0
    if include_state_difal and uf:
        uf_clean = str(uf).strip().upper()
        if uf_clean:
            state_difal_pct = _safe_float(configs.get(f"state_{uf_clean}_difal"), 0.0)

    total_pct = base_tax_pct + channel_difal_pct + state_difal_pct
    return base_tax_pct, channel_difal_pct, state_difal_pct, total_pct


def resolve_tax_rate(
    configs: Dict[str, Any],
    channel_name: Optional[str] = None,
    uf: Optional[str] = None,
    include_state_difal: bool = True,
) -> float:
    """Return effective decimal tax rate (e.g. 0.095 for 9.50%)."""
    _, _, _, total_pct = resolve_tax_breakdown(
        configs=configs,
        channel_name=channel_name,
        uf=uf,
        include_state_difal=include_state_difal,
    )
    return total_pct / 100.0


def resolve_taxes(
    item_total: float,
    configs: Dict[str, Any],
    channel_name: Optional[str] = None,
    uf: Optional[str] = None,
    include_state_difal: bool = True,
) -> float:
    """Taxes based on tax_percent + marketplace DIFAL + state DIFAL (e.g. PE)."""
    return item_total * resolve_tax_rate(
        configs=configs,
        channel_name=channel_name,
        uf=uf,
        include_state_difal=include_state_difal,
    )


def resolve_difal(sale_difal: Optional[float], revenue_ratio: float) -> float:
    """
    DIFAL amount proportional to the item revenue ratio in the order.
    """
    if sale_difal and float(sale_difal) > 0:
        return float(sale_difal) * revenue_ratio
    return 0.0


@dataclass
class ItemEconomics:
    unit_price: float
    quantity: float
    total_revenue: float
    total_cost: float
    commission: float
    freight: float
    taxes: float
    logistics: float
    difal: float
    tax_credit: float
    ads: float
    profit: float
    margin_pct: float
    acos: float
    tacos: float
    erp_subsidy: float = 0.0


def compute_item_economics(
    item_revenue: float,
    quantity: float,
    cost_price: float,
    channel_name: str,
    revenue_ratio: float,
    configs: Dict[str, Any],
    real_commission: Optional[float] = None,
    real_freight: Optional[float] = None,
    sale_difal: Optional[float] = None,
    tax_credit_unit: float = 0.0,
    ads_spend: float = 0.0,
    use_raw: bool = False,
    uf: Optional[str] = None,
    include_state_difal: bool = True,
    weight_kg: Optional[float] = None,
) -> ItemEconomics:
    """
    Calculates the full economics for a sale item.
    """
    qty = float(quantity or 0)
    unit_price = item_revenue / qty if qty > 0 else 0.0
    total_cost = float(cost_price or 0) * qty

    commission = resolve_commission(
        unit_price=unit_price,
        quantity=qty,
        channel_name=channel_name,
        configs=configs,
        real_commission=real_commission,
    )
    erp_subsidy = resolve_erp_subsidy_credit(
        item_total=item_revenue,
        channel_name=channel_name,
        configs=configs,
        real_commission=real_commission,
        unit_price=unit_price,
    )

    freight = resolve_freight(
        item_total=item_revenue,
        revenue_ratio=revenue_ratio,
        configs=configs,
        channel_name=channel_name,
        real_freight=real_freight,
        use_raw=use_raw,
        unit_price=unit_price,
        quantity=qty,
        weight_kg=weight_kg,
    )

    taxes = resolve_taxes(
        item_revenue,
        configs,
        channel_name=channel_name,
        uf=uf,
        include_state_difal=include_state_difal,
    )
    logistics = resolve_logistics(revenue_ratio, qty, configs)
    difal = resolve_difal(sale_difal, revenue_ratio)
    tax_credit = float(tax_credit_unit or 0.0) * qty

    # Deductions: net commission after ERP subsidy credit + freight + taxes + logistics
    deductions = commission - erp_subsidy + freight + taxes + logistics

    # Profit: Revenue - CMV - Deductions - Ads + Tax Credit
    profit = item_revenue - total_cost - deductions - ads_spend + tax_credit
    margin_pct = (profit / item_revenue * 100.0) if item_revenue > 0 else 0.0
    tacos = (ads_spend / item_revenue * 100.0) if item_revenue > 0 else 0.0
    acos = tacos

    return ItemEconomics(
        unit_price=unit_price,
        quantity=qty,
        total_revenue=item_revenue,
        total_cost=total_cost,
        commission=commission,
        freight=freight,
        taxes=taxes,
        logistics=logistics,
        difal=difal,
        tax_credit=tax_credit,
        ads=ads_spend,
        profit=profit,
        margin_pct=margin_pct,
        acos=acos,
        tacos=tacos,
        erp_subsidy=erp_subsidy,
    )


def estimate_marketplace_target_price(
    seed_price: float,
    fixed_unit_costs: float,
    freight_rate: float,
    tax_rate: float,
    logistics_rate: float,
    ads_rate: float,
    target_margin_pct: float,
    config_ch: str,
    configs: Dict[str, Any],
    weight_kg: Optional[float] = None,
) -> float:
    """
    Iterative solver to find the optimal marketplace target price based on commission
    and weight-based freight brackets.
    """
    guess = seed_price if seed_price > 0 else max(fixed_unit_costs * 2, 1)

    for _ in range(16):
        commission_percent, fixed_fee, pix_subsidy_percent = resolve_commission_rule(
            guess, config_ch, configs
        )
        rule_freight = resolve_freight_rule_amount(guess, weight_kg, config_ch, configs)
        effective_freight_rate = 0.0 if rule_freight is not None else freight_rate
        effective_fixed_freight = rule_freight if rule_freight is not None else 0.0

        total_var_rates = (
            (commission_percent / 100.0)
            + (pix_subsidy_percent / 100.0)
            + effective_freight_rate
            + tax_rate
            + logistics_rate
            + ads_rate
            + target_margin_pct
        )

        if total_var_rates >= 1.0:
            return guess

        next_guess = (fixed_unit_costs + fixed_fee + effective_fixed_freight) / (
            1.0 - total_var_rates
        )

        if abs(next_guess - guess) < 0.01:
            return next_guess

        guess = next_guess

    return guess
