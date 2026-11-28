"""Financial projection helpers for the S&OP matrix.

The S&OP screen owns the sales and inventory plan, while the purchase
simulator owns import-cost math.  This module is the bridge between them:
planned purchases are sent through the same pure calculation used by the
purchase simulator and the result is aggregated by planning month.
"""

from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any, Iterable, Mapping, Sequence

from app.modules.purchase.math_logic import calculate_operation_math
from app.modules.sales.margin_engine import DEFAULT_TAX_PERCENT


DEFAULT_PURCHASE_PREMISES: dict[str, float] = {
    "exchange_rate": 5.50,
    "freight_value": 3000.0,
    "insurance_value": 0.0,
    "thc_value": 0.0,
    "siscomex_value": 0.0,
    "extra_cost": 0.0,
    "freight_agent_fee": 0.0,
    "merchant_marine_tax": 0.0,
    "storage_fee": 0.0,
    "li_licensing_fee": 0.0,
    "li_emission_fee": 0.0,
    "pro_employment_fund": 0.0,
    "customs_broker_fee": 0.0,
    "national_transport_cost": 0.0,
    "lisa_reception_fee": 0.0,
    "icms_fixed_cost": 12.0,
    "inspection_fee": 0.0,
    "advisory_fee": 0.0,
}


def _number(value: Any, default: float = 0.0) -> float:
    try:
        return float(value if value is not None else default)
    except (TypeError, ValueError):
        return default


def _text(value: Any) -> str:
    return str(value or "").strip()


def load_purchase_premises(configs: Mapping[str, Any]) -> dict[str, float]:
    """Read the persisted quick-purchase premises with safe defaults."""

    premises = dict(DEFAULT_PURCHASE_PREMISES)
    raw = configs.get("quick_purchase_premissas")
    if raw:
        try:
            parsed = json.loads(raw) if isinstance(raw, str) else raw
            if isinstance(parsed, dict):
                for key in premises:
                    if key in parsed:
                        premises[key] = _number(parsed[key], premises[key])
        except (TypeError, ValueError, json.JSONDecodeError):
            # A malformed saved preference must not make the planning page fail.
            pass

    return premises


def _copy_catalog_item(catalog_item: Any, quantity: int) -> SimpleNamespace:
    """Create a detached simulation item from a saved purchase catalog item."""

    source = catalog_item.model_dump() if hasattr(catalog_item, "model_dump") else vars(catalog_item)
    fields = {
        "id": source.get("id"),
        "product_name": source.get("product_name") or "Produto sem nome",
        "product_sku": source.get("product_sku"),
        "ncm_code": source.get("ncm_code") or "",
        "quantity": quantity,
        "unit_exw": _number(source.get("unit_exw")),
        "unit_fob": _number(source.get("unit_fob")),
        "quantity_per_carton": max(1, int(_number(source.get("quantity_per_carton"), 1))),
        "carton_length": _number(source.get("carton_length")),
        "carton_width": _number(source.get("carton_width")),
        "carton_height": _number(source.get("carton_height")),
        "carton_net_weight": _number(source.get("carton_net_weight")),
        "carton_gross_weight": _number(source.get("carton_gross_weight")),
        "ii_tax_rate": _number(source.get("ii_tax_rate")),
        "ipi_tax_rate": _number(source.get("ipi_tax_rate")),
        "pis_tax_rate": _number(source.get("pis_tax_rate")),
        "cofins_tax_rate": _number(source.get("cofins_tax_rate")),
        "icms_rate": _number(source.get("icms_rate")),
        "sale_price": _number(source.get("sale_price")),
        "voltage_mode": source.get("voltage_mode") or "single",
        "variants": [],
    }
    return SimpleNamespace(**fields)


def _fallback_item(row: Any, quantity: int) -> SimpleNamespace:
    """Build a zero-cost item so missing catalog data is explicit, not fatal."""

    return SimpleNamespace(
        id=None,
        product_name=_text(getattr(row, "product_name", "Produto sem nome")),
        product_sku=_text(getattr(row, "product_sku", "")),
        ncm_code="",
        quantity=quantity,
        unit_exw=0.0,
        unit_fob=0.0,
        quantity_per_carton=1,
        carton_length=0.0,
        carton_width=0.0,
        carton_height=0.0,
        carton_net_weight=0.0,
        carton_gross_weight=0.0,
        ii_tax_rate=0.0,
        ipi_tax_rate=0.0,
        pis_tax_rate=0.0,
        cofins_tax_rate=0.0,
        icms_rate=0.0,
        sale_price=0.0,
        voltage_mode="single",
        variants=[],
    )


def _catalog_maps(catalog_items: Iterable[Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    by_sku: dict[str, Any] = {}
    by_name: dict[str, Any] = {}
    for item in catalog_items:
        sku = _text(getattr(item, "product_sku", ""))
        name = _text(getattr(item, "product_name", "")).lower()
        if sku and sku not in by_sku:
            by_sku[sku] = item
        if name and name not in by_name:
            by_name[name] = item
    return by_sku, by_name


def _match_catalog(row: Any, by_sku: Mapping[str, Any], by_name: Mapping[str, Any]) -> Any | None:
    sku = _text(getattr(row, "product_sku", ""))
    name = _text(getattr(row, "product_name", "")).lower()
    return by_sku.get(sku) or by_name.get(name)


def _financial_config(configs: Mapping[str, Any], key: str) -> float:
    return _number(configs.get(key)) / 100.0


def calculate_sop_financials(
    rows: Sequence[Any],
    months: Sequence[tuple[int, int]],
    catalog_items: Iterable[Any],
    product_profiles: Iterable[Any],
    configs: Mapping[str, Any],
    fixed_costs_by_month: Mapping[Any, float] | None = None,
) -> dict[str, Any]:
    """Return monthly P&L and cash projections for the current S&OP matrix."""

    premises = load_purchase_premises(configs)
    by_sku, by_name = _catalog_maps(catalog_items)
    profile_by_sku = {
        _text(getattr(profile, "product_sku", "")): profile
        for profile in product_profiles
        if _text(getattr(profile, "product_sku", ""))
    }

    monthly: list[dict[str, Any]] = []
    cumulative_cash_flow = 0.0
    total_unmatched = 0

    for year, month in months:
        month_key = (year, month)
        purchase_items: list[SimpleNamespace] = []
        planned_purchase_qty = 0
        unmatched_products = 0

        for row in rows:
            month_data = next(
                (item for item in getattr(row, "months", []) if (item.year, item.month) == month_key),
                None,
            )
            quantity = int(_number(getattr(month_data, "planned_purchase_qty", 0))) if month_data else 0
            if quantity <= 0:
                continue

            planned_purchase_qty += quantity
            catalog_item = _match_catalog(row, by_sku, by_name)
            if catalog_item is None:
                unmatched_products += 1
                purchase_items.append(_fallback_item(row, quantity))
            else:
                purchase_items.append(_copy_catalog_item(catalog_item, quantity))

        total_unmatched += unmatched_products
        first_payment = 0.0
        mold = 0.0
        nationalization = 0.0
        total_import_cash = 0.0

        if purchase_items:
            operation = SimpleNamespace(
                name=f"S&OP {month:02d}/{year}",
                **premises,
                custom_costs=[],
            )
            calculate_operation_math(purchase_items, operation, configs, premises["exchange_rate"])
            first_payment = sum(_number(getattr(item, "fob_30_percent")) for item in purchase_items)
            mold = sum(_number(getattr(item, "fob_70_percent")) for item in purchase_items)
            total_import_cash = sum(
                _number(getattr(item, "real_total_import_cost")) for item in purchase_items
            )
            first_payment *= premises["exchange_rate"]
            mold *= premises["exchange_rate"]
            nationalization = total_import_cash - first_payment - mold

        sales_qty = 0
        gross_revenue = 0.0
        cmv = 0.0
        tax_credit = 0.0
        for row in rows:
            month_data = next(
                (item for item in getattr(row, "months", []) if (item.year, item.month) == month_key),
                None,
            )
            if not month_data:
                continue
            consolidated = int(_number(getattr(month_data, "consolidated_qty", 0)))
            forecast = int(_number(getattr(month_data, "forecast_qty", 0)))
            target = int(_number(getattr(month_data, "target_qty", 0)))
            quantity = max(consolidated, forecast) if forecast and not target else target
            price = _number(getattr(month_data, "target_price", 0))
            sales_qty += quantity
            gross_revenue += quantity * price
            cmv += quantity * _number(getattr(row, "unit_cost", 0))
            profile = profile_by_sku.get(_text(getattr(row, "product_sku", "")))
            tax_credit += quantity * _number(getattr(profile, "tax_credit", 0))

        commission_cost = gross_revenue * _financial_config(configs, "commission_percent")
        freight_cost = gross_revenue * _financial_config(configs, "freight_percent")
        tax_rate = (
            _financial_config(configs, "tax_percent")
            if "tax_percent" in configs
            else (DEFAULT_TAX_PERCENT / 100.0)
        )
        tax_cost = gross_revenue * tax_rate
        ads_cost = gross_revenue * _financial_config(configs, "ads_percent")
        logistics_cost = sales_qty * (
            _number(configs.get("logistics_fixed_per_order"))
            + _number(configs.get("logistics_fixed_per_item"))
        )
        
        # Puxa custo fixo real dos lançamentos do financeiro se disponível
        if fixed_costs_by_month and month_key in fixed_costs_by_month:
            fixed_cost = fixed_costs_by_month[month_key]
        elif fixed_costs_by_month and "_recurring_baseline" in fixed_costs_by_month and fixed_costs_by_month["_recurring_baseline"] > 0:
            fixed_cost = fixed_costs_by_month["_recurring_baseline"]
        else:
            fixed_cost = sales_qty * _number(configs.get("fixed_cost_unit"))
            
        sales_deductions = commission_cost + freight_cost + tax_cost + ads_cost + logistics_cost
        net_revenue = gross_revenue - commission_cost - freight_cost - tax_cost
        operating_profit = (
            gross_revenue - cmv - sales_deductions - fixed_cost + tax_credit
        )
        operating_margin_pct = operating_profit / gross_revenue * 100 if gross_revenue else 0.0
        cash_after_purchases = operating_profit - total_import_cash
        cumulative_cash_flow += cash_after_purchases

        stock_units = sum(
            _number(
                getattr(
                    next(
                        (item for item in getattr(row, "months", []) if (item.year, item.month) == month_key),
                        None,
                    ),
                    "projected_stock",
                    0,
                )
            )
            for row in rows
        )
        rupture_count = sum(
            1
            for row in rows
            if (
                (month_data := next(
                    (item for item in getattr(row, "months", []) if (item.year, item.month) == month_key),
                    None,
                ))
                is not None
                and _number(getattr(month_data, "projected_stock", 0))
                < _number(getattr(month_data, "target_qty", 0))
            )
        )

        monthly.append(
            {
                "year": year,
                "month": month,
                "sales_qty": sales_qty,
                "planned_purchase_qty": planned_purchase_qty,
                "gross_revenue": round(gross_revenue, 2),
                "net_revenue": round(net_revenue, 2),
                "cmv": round(cmv, 2),
                "commission_cost": round(commission_cost, 2),
                "freight_cost": round(freight_cost, 2),
                "tax_cost": round(tax_cost, 2),
                "ads_cost": round(ads_cost, 2),
                "logistics_cost": round(logistics_cost, 2),
                "fixed_cost": round(fixed_cost, 2),
                "tax_credit": round(tax_credit, 2),
                "operating_profit": round(operating_profit, 2),
                "operating_margin_pct": round(operating_margin_pct, 2),
                "first_payment": round(first_payment, 2),
                "mold": round(mold, 2),
                "nationalization": round(nationalization, 2),
                "total_import_cash": round(total_import_cash, 2),
                "cash_after_purchases": round(cash_after_purchases, 2),
                "cumulative_cash_flow": round(cumulative_cash_flow, 2),
                "stock_units": round(stock_units, 2),
                "rupture_count": rupture_count,
                "unmatched_products": unmatched_products,
            }
        )

    def total(key: str) -> float:
        return round(sum(_number(item.get(key)) for item in monthly), 2)

    gross_revenue = total("gross_revenue")
    operating_profit = total("operating_profit")
    summary = {
        "sales_qty": int(total("sales_qty")),
        "planned_purchase_qty": int(total("planned_purchase_qty")),
        "gross_revenue": gross_revenue,
        "net_revenue": total("net_revenue"),
        "cmv": total("cmv"),
        "sales_costs": round(
            total("commission_cost")
            + total("freight_cost")
            + total("tax_cost")
            + total("ads_cost")
            + total("logistics_cost")
            + total("fixed_cost"),
            2,
        ),
        "tax_credit": total("tax_credit"),
        "operating_profit": operating_profit,
        "operating_margin_pct": round(operating_profit / gross_revenue * 100, 2)
        if gross_revenue
        else 0.0,
        "first_payment": total("first_payment"),
        "mold": total("mold"),
        "nationalization": total("nationalization"),
        "total_import_cash": total("total_import_cash"),
        "cash_after_purchases": total("cash_after_purchases"),
        "ending_stock_units": monthly[-1]["stock_units"] if monthly else 0.0,
        "total_ruptures": sum(int(item["rupture_count"]) for item in monthly),
        "unmatched_products": total_unmatched,
    }

    return {
        "summary": summary,
        "monthly": monthly,
        "premises": {
            **premises,
            "container_capacity_cbm": _number(configs.get("cbm_40hc"), 68.0),
            "source": "quick_purchase_premissas",
            "payment_split": {"first_payment_pct": 30.0, "mold_pct": 70.0},
        },
    }
