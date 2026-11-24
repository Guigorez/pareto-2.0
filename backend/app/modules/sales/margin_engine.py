"""
Margin Engine - Centralized Financial & Margin Calculations
============================================================
Single source of truth for margin, commission, freight, tax, and logistics
calculations across all sales analytics endpoints.
"""

from dataclasses import dataclass
import json
from typing import Any, Dict, Optional, Tuple
from sqlalchemy import and_, func
from app.modules.sales.models import Sale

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
    E.g. 'MERCADO LIVRE' -> 'ML', 'TIKTOK NOVOON' -> 'TIKTOK', 'SHOPEE' -> 'SHOPEE'."""
    if not raw_channel:
        return raw_channel
    clean = raw_channel.strip().upper()
    if clean in CHANNEL_CONFIG_MAP:
        return CHANNEL_CONFIG_MAP[clean]
    if clean.startswith("TIKTOK") or clean.startswith("TIK TOK"):
        return "TIKTOK"
    if clean.startswith("MERCADO LIVRE") or clean.startswith("MERCADOLIVRE") or clean.startswith("MERCADO_LIVRE"):
        return "ML"
    return CHANNEL_CONFIG_MAP.get(raw_channel, raw_channel)


def resolve_commission_rule(
    price: float, channel_name: str, configs: Dict[str, Any]
) -> Tuple[float, float, float]:
    """
    Finds matching commission rule (percent, fixed_fee, pix_subsidy_percent)
    from configs for a given channel and unit price.
    """
    config_ch = normalize_channel_for_config(channel_name)
    rules_str = configs.get(f"marketplace_{config_ch}_commission_rules")
    applied_rule = None

    if rules_str and isinstance(rules_str, str):
        try:
            rules = json.loads(rules_str)
            for rule in rules:
                min_price = rule.get("minPrice")
                max_price = rule.get("maxPrice")

                above_min = min_price is None or price >= float(min_price)
                below_max = max_price is None or price <= float(max_price)

                if above_min and below_max:
                    applied_rule = rule
                    break
        except Exception:
            pass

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
) -> float:
    """
    Returns the ERP subsidy credit (in currency) for realized ERP sales when
    real_commission is not consolidated yet. Ignored once consolidated and
    never applied to target-price simulators.
    """
    if real_commission is not None or item_total <= 0:
        return 0.0

    config_ch = normalize_channel_for_config(channel_name)
    raw_rate = configs.get(f"marketplace_{config_ch}_erp_subsidy", 0.0)
    try:
        subsidy_pct = max(0.0, float(raw_rate or 0.0))
    except (TypeError, ValueError):
        return 0.0

    if subsidy_pct <= 0.0:
        return 0.0

    return item_total * (subsidy_pct / 100.0)


def resolve_freight(
    item_total: float,
    revenue_ratio: float,
    configs: Dict[str, Any],
    channel_name: str,
    real_freight: Optional[float] = None,
    use_raw: bool = False,
) -> float:
    """
    Resolves freight cost for an item. If real_freight is available on the order and not using raw sales,
    freight is proportional to the item's share of order revenue. Otherwise, uses channel freight %.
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


def resolve_taxes(item_total: float, configs: Dict[str, Any]) -> float:
    """
    Taxes based on tax_percent config.
    """
    taxes_rate = float(configs.get("tax_percent", 0.0)) / 100.0
    return item_total * taxes_rate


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
    )

    freight = resolve_freight(
        item_total=item_revenue,
        revenue_ratio=revenue_ratio,
        configs=configs,
        channel_name=channel_name,
        real_freight=real_freight,
        use_raw=use_raw,
    )

    taxes = resolve_taxes(item_revenue, configs)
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
) -> float:
    """
    Iterative solver to find the optimal marketplace target price based on commission brackets.
    """
    guess = seed_price if seed_price > 0 else max(fixed_unit_costs * 2, 1)

    for _ in range(8):
        commission_percent, fixed_fee, pix_subsidy_percent = resolve_commission_rule(
            guess, config_ch, configs
        )

        total_var_rates = (
            (commission_percent / 100.0)
            + (pix_subsidy_percent / 100.0)
            + freight_rate
            + tax_rate
            + logistics_rate
            + ads_rate
            + target_margin_pct
        )

        if total_var_rates >= 1.0:
            return guess

        next_guess = (fixed_unit_costs + fixed_fee) / (1.0 - total_var_rates)

        if abs(next_guess - guess) < 0.01:
            return next_guess

        guess = next_guess

    return guess
