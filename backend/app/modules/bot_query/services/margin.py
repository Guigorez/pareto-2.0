from decimal import Decimal, ROUND_CEILING
from math import isfinite
from typing import Any

from sqlmodel import Session

from app.modules.bot_query.page_contracts import MarginScenario
from app.modules.inventory.product_profile_service import ProductProfileService
from app.modules.sales.analytics_context import get_financial_configs
from app.modules.sales.margin_engine import (
    DEFAULT_MARKETPLACE_COMMISSION_PERCENT,
    estimate_marketplace_target_price,
    resolve_billed_weight_kg,
    resolve_commission,
    resolve_freight,
    resolve_logistics,
    resolve_tax_rate,
    resolve_taxes,
)


_DEFAULT_COMMISSION_PERCENT = DEFAULT_MARKETPLACE_COMMISSION_PERCENT


def _marketplace_configs(configs: dict[str, Any], channel: str) -> dict[str, Any]:
    # The page also recognizes legacy names for Mercado Livre and Magalu.
    marketplace_names = dict.fromkeys(
        key.split("_", 2)[1]
        for key in configs
        if key.startswith("marketplace_") and key.count("_") >= 2
    )
    aliases = {"ML": "MERCADO", "MAGALU": "MAGAZINE"}
    alias = aliases.get(channel)
    matching_sources = [
        name
        for name in marketplace_names
        if name.upper() == channel or (alias and alias in name.upper())
    ]
    resolved = dict(configs)
    for field in ("commission", "commission_rules", "freight", "freight_rules", "difal"):
        canonical_key = f"marketplace_{channel}_{field}"
        if canonical_key in configs:
            continue
        for source in matching_sources:
            source_key = f"marketplace_{source}_{field}"
            if source_key in configs:
                resolved[canonical_key] = configs[source_key]
                break
    if channel in _DEFAULT_COMMISSION_PERCENT:
        resolved.setdefault(
            f"marketplace_{channel}_commission", _DEFAULT_COMMISSION_PERCENT[channel]
        )
    return resolved


def simulate_margin(
    session: Session, company_id: int, scenario: MarginScenario
) -> dict[str, Any]:
    product = None
    if scenario.sku is not None:
        product = ProductProfileService.get_product_detail(
            session, company_id, scenario.sku
        )
        if product is None:
            raise LookupError("Produto não encontrado.")

    unit_cost = scenario.unit_cost
    if unit_cost is None:
        # The ERP inventory uses zero when cost has not been supplied.
        if product is None or product.cost_price <= 0:
            raise ValueError(
                "CMV indisponível para o SKU. Informe unit_cost explicitamente."
            )
        unit_cost = product.cost_price

    tax_credit = scenario.tax_credit_per_unit
    if tax_credit is None:
        tax_credit = product.tax_credit if product else 0.0

    channel = scenario.marketplace
    configs = _marketplace_configs(get_financial_configs(session, company_id), channel)

    volume = scenario.volume
    freight_per_unit = scenario.freight_per_unit
    fixed_costs = scenario.ads_cost + scenario.other_costs
    logistics_per_unit = resolve_logistics(1, 1, configs)
    price = scenario.unit_price
    target_margin = scenario.target_margin_percent
    billed_weight_kg = (
        resolve_billed_weight_kg(
            product.weight_kg,
            product.length_cm,
            product.width_cm,
            product.height_cm,
        )
        if product is not None
        else None
    )

    if target_margin is not None:
        estimated_price = estimate_marketplace_target_price(
            seed_price=unit_cost * 1.5 or 100,
            fixed_unit_costs=(
                unit_cost
                + logistics_per_unit
                - tax_credit
                + (freight_per_unit or 0)
                + fixed_costs / volume
            ),
            freight_rate=resolve_freight(1, 1, configs, channel)
            if freight_per_unit is None
            else 0,
            tax_rate=resolve_tax_rate(
                configs, channel_name=channel, include_state_difal=False
            ),
            logistics_rate=0,
            ads_rate=0,
            target_margin_pct=target_margin / 100,
            config_ch=channel,
            configs=configs,
            weight_kg=None if freight_per_unit is not None else billed_weight_kg,
        )
        if not isfinite(estimated_price) or estimated_price > 1_000_000_000:
            raise ValueError(
                "Não foi possível calcular um preço para a margem solicitada."
            )
        price = float(
            Decimal(str(max(0.01, estimated_price))).quantize(
                Decimal("0.01"), rounding=ROUND_CEILING
            )
        )

    assert price is not None  # MarginScenario requires either a price or a target.
    revenue = price * volume
    cmv = unit_cost * volume
    commission = resolve_commission(price, volume, channel, configs)
    freight = (
        resolve_freight(
            revenue,
            1,
            configs,
            channel,
            unit_price=price,
            quantity=volume,
            weight_kg=billed_weight_kg,
        )
        if freight_per_unit is None
        else freight_per_unit * volume
    )
    logistics = logistics_per_unit * volume
    taxes = resolve_taxes(
        revenue, configs, channel_name=channel, include_state_difal=False
    )
    credits = tax_credit * volume
    total_costs = cmv + commission + freight + logistics + taxes + fixed_costs
    profit = revenue - total_costs + credits
    margin_percent = profit / revenue * 100
    if not all(
        map(
            isfinite,
            (unit_cost, tax_credit, revenue, total_costs, credits, margin_percent),
        )
    ):
        raise ValueError("As premissas financeiras geraram valores inválidos.")
    if target_margin is not None and margin_percent + 1e-7 < target_margin:
        raise ValueError(
            "O preço calculado não atingiu a margem solicitada com as regras vigentes."
        )

    return {
        "currency": "BRL",
        "sku": product.product_sku if product else None,
        "marketplace": channel,
        "volume": volume,
        "unit_price": price,
        "unit_cost": unit_cost,
        "unit_cost_source": "input"
        if scenario.unit_cost is not None
        else "inventory_catalog",
        "tax_credit_per_unit": tax_credit,
        "freight_per_unit_override": freight_per_unit,
        "target_margin_percent": target_margin,
        "gross_revenue": round(revenue, 2),
        "cmv": round(cmv, 2),
        "commission": round(commission, 2),
        "freight": round(freight, 2),
        "logistics": round(logistics, 2),
        "taxes": round(taxes, 2),
        "tax_credits": round(credits, 2),
        "ads_cost": round(scenario.ads_cost, 2),
        "other_costs": round(scenario.other_costs, 2),
        "total_costs": round(total_costs, 2),
        "net_profit": round(profit, 2),
        "margin_percent": round(margin_percent, 4),
    }
