"""
DRE Service - Demonstrativo de Resultado do Exercicio.

Aggregates data from multiple sources to build the income statement:
  - Block 1 (Revenue):   sales.total_value, taxes (config), refunds
  - Block 2 (COGS):      sales.total_cost, lisa_variavel
  - Block 3 (Variable):  marketplace commissions, freight, ad_spend
  - Block 4 (Fixed):     financial_postings by dre_subcategory (fixed group)
  - Block 5 (Financial): financial_postings by dre_subcategory (financial group)
"""
from __future__ import annotations

import calendar
from datetime import date
from decimal import Decimal
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.time import utcnow
from app.modules.config.models import AppConfig
from app.modules.finance.marketplace.models import MarketplaceSalesRecord
from app.modules.finance.models import DREPeriodClosing, DRESubcategoryDefinition, FinancialPosting
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.refunds.models import Refund
from app.modules.sales.models import AdSpend, Sale, SaleItem
from app.modules.sales.product_filters import (
    filter_items_excluding_products,
    is_excluded_product_name,
    parse_items,
)

from .dre_schemas import (
    DREBlock,
    DREBlockComparative,
    DREComparativeResponse,
    DRELineComparative,
    DRELineItem,
    DREMonthColumn,
    DREPeriodClosingResponse,
    DREResponse,
    DREYearSummaryItem,
)

MONTH_NAMES_PT = [
    "",
    "Janeiro",
    "Fevereiro",
    "Marco",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
]

DEFAULT_DRE_SUBCATEGORIES = [
    {"code": "lisa_variavel", "label": "Lisa Variavel", "block": "cogs", "sort_order": 10},
    {"code": "ads", "label": "ADS (Publicidade)", "block": "variable", "sort_order": 10},
    {"code": "lisa_fixo", "label": "Logistica: Lisa Fixo", "block": "fixed", "sort_order": 10},
    {"code": "salarios", "label": "Pessoal: Salarios Animoshop", "block": "fixed", "sort_order": 20},
    {"code": "pagamento_terceiros", "label": "Pagamento de Terceiros", "block": "fixed", "sort_order": 30},
    {"code": "tecnologia_sistemas", "label": "Tecnologia e Sistemas", "block": "fixed", "sort_order": 40},
    {"code": "outras_despesas_admin", "label": "Outras Despesas Admin", "block": "fixed", "sort_order": 50},
    {"code": "juros", "label": "Juros", "block": "financial", "sort_order": 10},
    {"code": "outras_despesas_financeiras", "label": "Outros custos financeiros", "block": "financial", "sort_order": 20},
]

LEGACY_INTEREST_CODES = {
    "juros",
    "juros_pronampe_caixa",
    "juros_pronampe_santander",
    "juros_bndes_santander",
    "juros_emprestimo_caixa_fgi",
    "juros_pronampe",
}

MARKETPLACE_CHANNEL_TOKENS = (
    "SHOPEE",
    "ML",
    "MERCADO LIVRE",
    "AMAZON",
    "OLIST",
    "MAGALU",
    "MADEIRA MADEIRA",
    "VIA VAREJO",
    "SITE",
    "TRAY",
    "TIKTOK",
)


def _pct(value: float, gross: float) -> Optional[float]:
    if gross == 0:
        return None
    return round(abs(value) / gross * 100, 2)


class DREService:
    @staticmethod
    async def _get_dynamic_subcategories(
        session: AsyncSession, company_id: int
    ) -> Dict[str, List[DRESubcategoryDefinition]]:
        existing = (
            await session.execute(
                select(DRESubcategoryDefinition).where(
                    DRESubcategoryDefinition.company_id == company_id
                )
            )
        ).scalars().all()

        existing_codes = {item.code for item in existing}
        created = False
        for item in DEFAULT_DRE_SUBCATEGORIES:
            if item["code"] in existing_codes:
                continue
            session.add(DRESubcategoryDefinition(company_id=company_id, **item))
            created = True

        if created:
            await session.commit()
            existing = (
                await session.execute(
                    select(DRESubcategoryDefinition).where(
                        DRESubcategoryDefinition.company_id == company_id
                    )
                )
            ).scalars().all()

        active = [item for item in existing if item.is_active]
        active.sort(key=lambda row: (row.block, row.sort_order, row.label))
        grouped: Dict[str, List[DRESubcategoryDefinition]] = {"cogs": [], "variable": [], "fixed": [], "financial": []}
        for item in active:
            if item.block in grouped:
                grouped[item.block].append(item)
        if any(item.code == "juros" for item in grouped["financial"]):
            grouped["financial"] = [
                item for item in grouped["financial"] if item.code not in LEGACY_INTEREST_CODES or item.code == "juros"
            ]
        return grouped

    @staticmethod
    def _normalize_rate(raw: object, fallback: float) -> float:
        try:
            value = float(raw)
        except (TypeError, ValueError):
            return fallback
        return value / 100 if value > 1 else value

    @staticmethod
    async def _table_exists(session: AsyncSession, table_name: str) -> bool:
        result = await session.execute(
            text("SELECT to_regclass(:table_name)"),
            {"table_name": table_name},
        )
        return result.scalar() is not None

    @staticmethod
    def _normalize_channel_name(channel: Optional[str]) -> str:
        from app.modules.sales.margin_engine import normalize_channel_for_config
        clean = (channel or "").upper().replace(" ANIMO SHOP", "").replace(" ANIMO FILIAL", "").strip()
        return normalize_channel_for_config(clean)

    @staticmethod
    def _is_marketplace_channel(channel: Optional[str]) -> bool:
        normalized = DREService._normalize_channel_name(channel)
        return any(token in normalized for token in MARKETPLACE_CHANNEL_TOKENS)

    @staticmethod
    def _safe_percent(value: float, base: float) -> float:
        if base == 0:
            return 0.0
        return round((value / base) * 100, 2)

    @staticmethod
    async def _get_configs(session: AsyncSession, company_id: int) -> Dict[str, object]:
        from app.modules.sales.margin_engine import DEFAULT_TAX_PERCENT, FINANCIAL_CONFIG_DEFAULTS

        stmt = select(AppConfig).where(AppConfig.company_id == company_id)
        result = await session.execute(stmt)
        configs_raw = result.scalars().all()
        config_map: Dict[str, str] = {c.key: c.value for c in configs_raw}

        tax_configs: Dict[str, float] = dict(FINANCIAL_CONFIG_DEFAULTS)
        for key, val in config_map.items():
            if key == "tax_percent" or (key.startswith("marketplace_") and key.endswith("_difal")) or (key.startswith("state_") and key.endswith("_difal")):
                try:
                    tax_configs[key] = float(val)
                except (TypeError, ValueError):
                    pass
        if "tax_percent" not in config_map and "taxes_percent" in config_map:
            tax_configs["tax_percent"] = DREService._normalize_rate(
                config_map["taxes_percent"], DEFAULT_TAX_PERCENT / 100.0
            ) * 100.0

        marketplace_commissions: Dict[str, float] = {}
        marketplace_erp_subsidies: Dict[str, float] = {}
        margin_configs: Dict[str, object] = dict(FINANCIAL_CONFIG_DEFAULTS)
        for key, val in config_map.items():
            if key == "commission_percent" or key == "freight_percent" or (
                key.startswith("marketplace_")
                and (key.endswith("_commission") or key.endswith("_freight"))
            ):
                margin_configs[key] = DREService._normalize_rate(val, 0.0) * 100.0
            elif key.startswith("marketplace_") and (
                key.endswith("_commission_rules") or key.endswith("_freight_rules")
            ):
                margin_configs[key] = val
            else:
                try:
                    margin_configs[key] = float(val)
                except (TypeError, ValueError):
                    margin_configs[key] = val

            if key.startswith("marketplace_") and key.endswith("_commission"):
                channel = key[len("marketplace_") : -len("_commission")].upper()
                marketplace_commissions[channel] = DREService._normalize_rate(val, 0.175)
            elif key.startswith("marketplace_") and key.endswith("_erp_subsidy"):
                channel = key[len("marketplace_") : -len("_erp_subsidy")].upper()
                try:
                    marketplace_erp_subsidies[channel] = max(0.0, float(val or 0.0)) / 100.0
                except (TypeError, ValueError):
                    marketplace_erp_subsidies[channel] = 0.0

        margin_configs["commission_percent"] = (
            DREService._normalize_rate(config_map.get("commission_percent", "0.175"), 0.175) * 100.0
        )
        margin_configs["freight_percent"] = (
            DREService._normalize_rate(config_map.get("freight_percent", "0"), 0.0) * 100.0
        )
        margin_configs.update(tax_configs)

        return {
            "taxes_percent": tax_configs["tax_percent"] / 100.0,
            "tax_configs": tax_configs,
            "margin_configs": margin_configs,
            "commission_percent": DREService._normalize_rate(
                config_map.get("commission_percent", "0.175"), 0.175
            ),
            **{f"commission_{ch}": v for ch, v in marketplace_commissions.items()},
            **{f"erp_subsidy_{ch}": v for ch, v in marketplace_erp_subsidies.items()},
        }

    @staticmethod
    async def _get_period_bounds(year: int, month: int) -> Tuple[date, date]:
        first_day = date(year, month, 1)
        last_day = date(year, month, calendar.monthrange(year, month)[1])
        return first_day, last_day

    @staticmethod
    async def _get_inventory_costs(session: AsyncSession, company_id: int) -> Dict[str, float]:
        stmt = select(Inventory.material_id, Inventory.sku, Inventory.cost_price).where(
            Inventory.company_id == company_id
        )
        rows = (await session.execute(stmt)).all()
        costs: Dict[str, float] = {}
        for row in rows:
            cost = float(row.cost_price or 0.0)
            if cost <= 0:
                continue
            material_id = str(row.material_id).strip() if row.material_id is not None else ""
            sku = str(row.sku or "").strip()
            if material_id:
                costs[material_id] = cost
            if sku:
                costs[sku] = cost
        return costs

    @staticmethod
    def _extract_sale_cost_from_items(items: List[Dict], inventory_costs: Dict[str, float]) -> float:

        total_cost = 0.0
        for item in items:
            try:
                qty = float(item.get("quantity") or 0.0)
                if qty <= 0:
                    continue
                code_raw = item.get("code")
                code = str(code_raw).strip() if code_raw is not None else ""
                sku = str(item.get("sku") or "").strip()
                unit_cost = 0.0
                if code and code in inventory_costs:
                    unit_cost = float(inventory_costs[code] or 0.0)
                elif sku and sku in inventory_costs:
                    unit_cost = float(inventory_costs[sku] or 0.0)
                else:
                    unit_cost = float(item.get("cost") or item.get("cost_price") or 0.0)
                total_cost += unit_cost * qty
            except Exception:
                continue
        return total_cost

    @staticmethod
    async def _compute_single(
        session: AsyncSession,
        company_id: int,
        year: Optional[int] = None,
        month: Optional[int] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        taxes_mode: str = "auto",
        exclude_air_fryer: bool = False,
    ) -> Dict:
        if start_date and end_date:
            first_day, last_day = start_date, end_date
        elif year and month:
            first_day, last_day = await DREService._get_period_bounds(year, month)
        else:
            # Default to current month if nothing provided
            today = date.today()
            first_day, last_day = await DREService._get_period_bounds(today.year, today.month)
        configs = await DREService._get_configs(session, company_id)
        dynamic_subcategories = await DREService._get_dynamic_subcategories(session, company_id)
        cogs_defs = dynamic_subcategories["cogs"]
        variable_defs = dynamic_subcategories["variable"]
        fixed_defs = dynamic_subcategories["fixed"]
        financial_defs = dynamic_subcategories["financial"]

        from app.modules.sales.analytics_context import get_product_weights_async
        from app.modules.sales.margin_engine import (
            is_sale_status_valid,
            resolve_commission,
            resolve_erp_subsidy_credit,
            resolve_freight,
            resolve_taxes,
        )

        sales_stmt_full = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= first_day,
            Sale.issue_date <= last_day,
        )
        sales_period = [
            s
            for s in (await session.execute(sales_stmt_full)).scalars().all()
            if is_sale_status_valid(s.status)
        ]
        items_by_sale: Dict[int, List[Dict]] = {}
        if sales_period:
            sale_item_rows = (
                await session.execute(
                    select(SaleItem)
                    .join(Sale, Sale.id == SaleItem.sale_id)
                    .where(
                        Sale.company_id == company_id,
                        Sale.issue_date >= first_day,
                        Sale.issue_date <= last_day,
                        SaleItem.company_id == company_id,
                    )
                )
            ).scalars().all()
            for si in sale_item_rows:
                items_by_sale.setdefault(si.sale_id, []).append(
                    {
                        "code": si.code,
                        "name": si.name,
                        "quantity": float(si.quantity or 0),
                        "price": float(si.price or 0),
                        "cost": float(si.cost or 0),
                        "real_commission": si.real_commission,
                    }
                )

        product_weights: Dict[str, float] = (
            await get_product_weights_async(session, company_id)
            if await DREService._table_exists(session, "product_profiles")
            else {}
        )

        prepared_sales: List[Dict] = []
        for sale in sales_period:
            items = items_by_sale.get(sale.id) or parse_items(sale.items)
            if exclude_air_fryer:
                items = filter_items_excluding_products(items)
                if not items:
                    continue
                total_value = 0.0
                for item in items:
                    qty = float(item.get("quantity") or 0)
                    line_total = float(item.get("total") or 0)
                    if line_total == 0:
                        line_total = float(item.get("price") or 0) * qty
                    total_value += line_total
            else:
                total_value = float(sale.total_value or 0.0)

            prepared_sales.append(
                {
                    "sale": sale,
                    "items": items,
                    "total_value": float(total_value),
                }
            )

        gross_revenue = sum(item["total_value"] for item in prepared_sales)

        tax_configs = configs.get("tax_configs")
        if isinstance(tax_configs, dict):
            taxes_estimated = sum(
                resolve_taxes(
                    item["total_value"],
                    tax_configs,
                    channel_name=item["sale"].channel,
                    uf=getattr(item["sale"], "uf", None),
                )
                for item in prepared_sales
            )
        else:
            taxes_estimated = gross_revenue * float(configs["taxes_percent"])

        taxes_real_stmt = select(func.coalesce(func.sum(FinancialPosting.amount), 0.0)).where(
            FinancialPosting.company_id == company_id,
            FinancialPosting.type == "payable",
            FinancialPosting.dre_subcategory == "impostos_real",
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date)
            >= first_day,
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date)
            <= last_day,
        )
        taxes_actual = float((await session.execute(taxes_real_stmt)).scalar())

        if taxes_mode == "estimated":
            taxes = taxes_estimated
            taxes_mode_used = "estimated"
        elif taxes_mode == "actual":
            taxes = taxes_actual
            taxes_mode_used = "actual"
        else:
            if taxes_actual > 0:
                taxes = taxes_actual
                taxes_mode_used = "actual"
            else:
                taxes = taxes_estimated
                taxes_mode_used = "estimated"

        if await DREService._table_exists(session, "refunds"):
            ref_stmt = select(func.coalesce(func.sum(Refund.amount), 0.0)).where(
                Refund.company_id == company_id,
                Refund.status == "APPROVED",
                Refund.request_date >= first_day,
                Refund.request_date <= last_day,
            )
            devolucoes = float((await session.execute(ref_stmt)).scalar())
        else:
            devolucoes = 0.0

        inventory_costs = await DREService._get_inventory_costs(session, company_id)
        cmv = 0.0
        for item in prepared_sales:
            sale = item["sale"]
            filtered_items = item["items"]
            sale_total_cost = float(getattr(sale, "total_cost", 0.0) or 0.0)
            if sale_total_cost > 0 and not exclude_air_fryer:
                cmv += sale_total_cost
            else:
                cmv += DREService._extract_sale_cost_from_items(filtered_items, inventory_costs)

        cogs_codes = [item.code for item in cogs_defs]
        cogs_by_sub: Dict[str, float] = {}
        lisa_variavel = 0.0
        if cogs_codes:
            cogs_stmt = (
                select(
                    FinancialPosting.dre_subcategory,
                    func.coalesce(func.sum(FinancialPosting.amount), 0.0).label("total"),
                )
                .where(
                    FinancialPosting.company_id == company_id,
                    FinancialPosting.type == "payable",
                    FinancialPosting.dre_subcategory.in_(cogs_codes),
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) >= first_day,
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) <= last_day,
                )
                .group_by(FinancialPosting.dre_subcategory)
            )
            cogs_rows = (await session.execute(cogs_stmt)).all()
            cogs_by_sub = {row.dre_subcategory: float(row.total) for row in cogs_rows}
            lisa_variavel = sum(cogs_by_sub.values())

        faturamento_marketplaces = 0.0
        for item in prepared_sales:
            sale = item["sale"]
            if DREService._is_marketplace_channel(sale.channel):
                faturamento_marketplaces += float(item["total_value"])
        faturamento_loja_virtual = gross_revenue - faturamento_marketplaces
        faturamento_bruto_total = faturamento_loja_virtual + faturamento_marketplaces
        net_revenue = faturamento_bruto_total - taxes - devolucoes
        gross_profit = net_revenue - cmv - lisa_variavel

        taxas_marketplace_actual = 0.0
        frete_actual = 0.0

        if year and month:
            marketplace_month_label = MONTH_NAMES_PT[month]
            base_filters = (
                MarketplaceSalesRecord.company_id == company_id,
                MarketplaceSalesRecord.ano == year,
                MarketplaceSalesRecord.mes == marketplace_month_label,
            )
            if exclude_air_fryer:
                actual_marketplace_stmt = (
                    select(
                        MarketplaceSalesRecord.product_name,
                        func.coalesce(func.sum(func.abs(func.coalesce(MarketplaceSalesRecord.comissoes, 0.0))), 0.0),
                        func.coalesce(func.sum(func.abs(func.coalesce(MarketplaceSalesRecord.frete, 0.0))), 0.0),
                    )
                    .where(*base_filters)
                    .group_by(MarketplaceSalesRecord.product_name)
                )
                for prod_name, com_sum, frete_sum in (await session.execute(actual_marketplace_stmt)).all():
                    if not is_excluded_product_name(prod_name or ""):
                        taxas_marketplace_actual += float(com_sum or 0.0)
                        frete_actual += float(frete_sum or 0.0)
            else:
                actual_marketplace_stmt = select(
                    func.coalesce(func.sum(func.abs(func.coalesce(MarketplaceSalesRecord.comissoes, 0.0))), 0.0),
                    func.coalesce(func.sum(func.abs(func.coalesce(MarketplaceSalesRecord.frete, 0.0))), 0.0),
                ).where(*base_filters)
                com_sum, frete_sum = (await session.execute(actual_marketplace_stmt)).one()
                taxas_marketplace_actual = float(com_sum or 0.0)
                frete_actual = float(frete_sum or 0.0)

        sale_ids = [item["sale"].id for item in prepared_sales if item["sale"].id is not None]

        sale_items_by_sale: Dict[int, List] = {}
        for i in range(0, len(sale_ids), 500):
            chunk_ids = sale_ids[i : i + 500]
            sale_items_stmt = select(
                SaleItem.sale_id,
                SaleItem.quantity,
                SaleItem.price,
                SaleItem.real_commission,
            ).where(
                SaleItem.company_id == company_id,
                SaleItem.sale_id.in_(chunk_ids),
            )
            for item_row in (await session.execute(sale_items_stmt)).all():
                sale_items_by_sale.setdefault(item_row.sale_id, []).append(item_row)

        taxas_marketplace_estimated = 0.0
        frete_estimated = 0.0
        taxas_marketplace_hybrid = 0.0
        frete_hybrid = 0.0
        margin_configs = configs.get("margin_configs", {})

        for prepared in prepared_sales:
            sale = prepared["sale"]
            items = prepared["items"]
            total_value = float(prepared["total_value"])
            real_freight_val = getattr(sale, "real_freight", None)

            if items:
                raw_item_totals = [
                    float(it.get("total") or 0)
                    or (float(it.get("quantity") or 0) * float(it.get("price") or 0))
                    for it in items
                ]
                raw_sum = sum(raw_item_totals)
                for it, raw_total in zip(items, raw_item_totals):
                    revenue_ratio = (raw_total / raw_sum) if raw_sum > 0 else (1.0 / len(items))
                    allocated_total = (
                        total_value * revenue_ratio
                        if total_value > 0 and raw_sum > 0
                        else raw_total
                    )
                    qty = float(it.get("quantity") or 0)
                    unit_price = allocated_total / qty if qty > 0 else 0.0
                    code = str(it.get("code") or "").strip()
                    weight_kg = product_weights.get(code)
                    real_comm = it.get("real_commission")

                    taxas_marketplace_estimated += (
                        resolve_commission(
                            unit_price, qty, sale.channel, margin_configs, real_commission=None
                        )
                        - resolve_erp_subsidy_credit(
                            allocated_total, sale.channel, margin_configs, real_commission=None
                        )
                    )
                    taxas_marketplace_hybrid += (
                        resolve_commission(
                            unit_price, qty, sale.channel, margin_configs, real_commission=real_comm
                        )
                        - resolve_erp_subsidy_credit(
                            allocated_total, sale.channel, margin_configs, real_commission=real_comm
                        )
                    )
                    frete_estimated += resolve_freight(
                        allocated_total,
                        revenue_ratio,
                        margin_configs,
                        sale.channel,
                        real_freight=None,
                        use_raw=True,
                        unit_price=unit_price,
                        quantity=qty,
                        weight_kg=weight_kg,
                    )
                    frete_hybrid += resolve_freight(
                        allocated_total,
                        revenue_ratio,
                        margin_configs,
                        sale.channel,
                        real_freight=real_freight_val,
                        use_raw=False,
                        unit_price=unit_price,
                        quantity=qty,
                        weight_kg=weight_kg,
                    )
            else:
                qty = max(float(getattr(sale, "items_count", 1) or 1), 1.0)
                unit_price = total_value / qty
                comm_no_real = (
                    resolve_commission(
                        unit_price, qty, sale.channel, margin_configs, real_commission=None
                    )
                    - resolve_erp_subsidy_credit(
                        total_value, sale.channel, margin_configs, real_commission=None
                    )
                )
                taxas_marketplace_estimated += comm_no_real
                taxas_marketplace_hybrid += comm_no_real
                frete_estimated += resolve_freight(
                    total_value,
                    1.0,
                    margin_configs,
                    sale.channel,
                    real_freight=None,
                    use_raw=True,
                    unit_price=unit_price,
                    quantity=qty,
                )
                frete_hybrid += resolve_freight(
                    total_value,
                    1.0,
                    margin_configs,
                    sale.channel,
                    real_freight=real_freight_val,
                    use_raw=False,
                    unit_price=unit_price,
                    quantity=qty,
                )

        if taxes_mode == "actual":
            taxas_marketplace = taxas_marketplace_actual
            frete = frete_actual
        elif taxes_mode == "estimated":
            taxas_marketplace = taxas_marketplace_estimated
            frete = frete_estimated
        else:
            taxas_marketplace = taxas_marketplace_hybrid
            frete = frete_hybrid

        ads_stmt = select(func.coalesce(func.sum(AdSpend.spent), 0.0)).where(
            AdSpend.company_id == company_id,
            AdSpend.spend_date >= first_day,
            AdSpend.spend_date <= last_day,
        )
        ads_module = float((await session.execute(ads_stmt)).scalar())
        ads_posting_stmt = select(func.coalesce(func.sum(FinancialPosting.amount), 0.0)).where(
            FinancialPosting.company_id == company_id,
            FinancialPosting.type == "payable",
            FinancialPosting.dre_subcategory == "ads",
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) >= first_day,
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) <= last_day,
        )
        ads_postings = float((await session.execute(ads_posting_stmt)).scalar())
        ads = ads_module if ads_module > 0 else ads_postings

        contribution_margin = gross_profit - taxas_marketplace - frete - ads

        fixed_by_sub: Dict[str, float] = {}
        fixed_codes = [item.code for item in fixed_defs]
        if fixed_codes:
            fixed_stmt = (
                select(
                    FinancialPosting.dre_subcategory,
                    func.coalesce(func.sum(FinancialPosting.amount), 0.0).label("total"),
                )
                .where(
                    FinancialPosting.company_id == company_id,
                    FinancialPosting.type == "payable",
                    FinancialPosting.dre_subcategory.in_(fixed_codes),
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date)
                    >= first_day,
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date)
                    <= last_day,
                )
                .group_by(FinancialPosting.dre_subcategory)
            )
            fixed_rows = (await session.execute(fixed_stmt)).all()
            fixed_by_sub = {row.dre_subcategory: float(row.total) for row in fixed_rows}

        total_fixed = sum(fixed_by_sub.values())
        ebitda = contribution_margin - total_fixed

        fin_by_sub: Dict[str, float] = {}
        fin_titles_by_sub: Dict[str, List[Dict[str, float | str]]] = {}
        financial_codes = [item.code for item in financial_defs]
        financial_query_codes = sorted(set(financial_codes) | LEGACY_INTEREST_CODES)
        if financial_query_codes:
            fin_stmt = (
                select(
                    FinancialPosting.dre_subcategory,
                    func.coalesce(func.sum(FinancialPosting.amount), 0.0).label("total"),
                )
                .where(
                    FinancialPosting.company_id == company_id,
                    FinancialPosting.type == "payable",
                    FinancialPosting.dre_subcategory.in_(financial_query_codes),
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date)
                    >= first_day,
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date)
                    <= last_day,
                )
                .group_by(FinancialPosting.dre_subcategory)
            )
            fin_rows = (await session.execute(fin_stmt)).all()
            raw_fin_by_sub = {row.dre_subcategory: float(row.total) for row in fin_rows}

            for code, total in raw_fin_by_sub.items():
                normalized_code = "juros" if code in LEGACY_INTEREST_CODES else code
                fin_by_sub[normalized_code] = fin_by_sub.get(normalized_code, 0.0) + total

            fin_titles_stmt = (
                select(
                    FinancialPosting.dre_subcategory,
                    FinancialPosting.title,
                    func.coalesce(func.sum(FinancialPosting.amount), 0.0).label("total"),
                )
                .where(
                    FinancialPosting.company_id == company_id,
                    FinancialPosting.type == "payable",
                    FinancialPosting.dre_subcategory.in_(financial_query_codes),
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) >= first_day,
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) <= last_day,
                )
                .group_by(FinancialPosting.dre_subcategory, FinancialPosting.title)
            )
            fin_title_rows = (await session.execute(fin_titles_stmt)).all()
            for row in fin_title_rows:
                normalized_code = "juros" if row.dre_subcategory in LEGACY_INTEREST_CODES else row.dre_subcategory
                fin_titles_by_sub.setdefault(normalized_code, []).append(
                    {"title": row.title, "value": float(row.total)}
                )

            for code in fin_titles_by_sub:
                fin_titles_by_sub[code].sort(key=lambda item: str(item["title"]).lower())

        total_financial = sum(fin_by_sub.values())
        net_income = ebitda - total_financial

        gross_margin_percent = DREService._safe_percent(gross_profit, net_revenue)
        contribution_margin_percent = DREService._safe_percent(contribution_margin, gross_revenue)
        net_margin_percent = DREService._safe_percent(net_income, gross_revenue)

        return {
            "gross_revenue": faturamento_bruto_total,
            "faturamento_loja_virtual": faturamento_loja_virtual,
            "faturamento_marketplaces": faturamento_marketplaces,
            "taxes": taxes,
            "taxes_estimated": taxes_estimated,
            "taxes_actual": taxes_actual,
            "taxes_mode_used": taxes_mode_used,
            "devolucoes": devolucoes,
            "net_revenue": net_revenue,
            "cmv": cmv,
            "lisa_variavel": lisa_variavel,
            "cogs_by_sub": cogs_by_sub,
            "gross_profit": gross_profit,
            "gross_margin_percent": gross_margin_percent,
            "taxas_marketplace": taxas_marketplace,
            "frete": frete,
            "ads": ads,
            "variable_defs": variable_defs,
            "contribution_margin": contribution_margin,
            "contribution_margin_percent": contribution_margin_percent,
            "fixed_by_sub": fixed_by_sub,
            "total_fixed": total_fixed,
            "ebitda": ebitda,
            "fin_by_sub": fin_by_sub,
            "fin_titles_by_sub": fin_titles_by_sub,
            "cogs_defs": cogs_defs,
            "fixed_defs": fixed_defs,
            "financial_defs": financial_defs,
            "total_financial": total_financial,
            "net_income": net_income,
            "net_margin_percent": net_margin_percent,
        }

    @staticmethod
    def _build_blocks(data: Dict, gross: float) -> List[DREBlock]:
        revenue_items = [
            DRELineItem(key="faturamento_bruto", label="(+) Faturamento Bruto Total", value=data["gross_revenue"], pct_gross=_pct(data["gross_revenue"], gross)),
            DRELineItem(key="faturamento_loja_virtual", label="Faturamento Loja Virtual", value=data["faturamento_loja_virtual"], is_subitem=True),
            DRELineItem(key="faturamento_marketplaces", label="Faturamento Marketplaces", value=data["faturamento_marketplaces"], is_subitem=True),
            DRELineItem(key="impostos", label="(-) Impostos", value=data["taxes"], is_deduction=True, pct_gross=_pct(data["taxes"], gross)),
            DRELineItem(key="devolucoes", label="(-) Devolucoes e Cancelamentos", value=data["devolucoes"], is_deduction=True, pct_gross=_pct(data["devolucoes"], gross)),
            DRELineItem(key="receita_liquida", label="(=) RECEITA LIQUIDA", value=data["net_revenue"], is_result=True, pct_gross=_pct(data["net_revenue"], gross)),
        ]

        cogs_items = [
            DRELineItem(key="cmv", label="(-) CMV (Custo Mercadoria Vendida)", value=data["cmv"], is_deduction=True, pct_gross=_pct(data["cmv"], gross)),
        ]
        for item in data["cogs_defs"]:
            value = data["cogs_by_sub"].get(item.code, 0.0)
            cogs_items.append(
                DRELineItem(
                    key=item.code,
                    label=f"(-) {item.label}",
                    value=value,
                    is_deduction=True,
                    pct_gross=_pct(value, gross),
                )
            )
        cogs_items.extend([
            DRELineItem(key="lucro_bruto", label="(=) LUCRO BRUTO", value=data["gross_profit"], is_result=True, pct_gross=_pct(data["gross_profit"], gross)),
            DRELineItem(key="margem_bruta_percent", label="% Margem Bruta", value=data["gross_margin_percent"], display_mode="percent"),
        ])

        variable_items = [
            DRELineItem(key="taxas_marketplace", label="(-) Taxas Marketplace / Comissoes", value=data["taxas_marketplace"], is_deduction=True, pct_gross=_pct(data["taxas_marketplace"], gross)),
            DRELineItem(key="frete", label="(-) Frete de Envio (Expedicao)", value=data["frete"], is_deduction=True, pct_gross=_pct(data["frete"], gross)),
            DRELineItem(key="ads", label="(-) ADS", value=data["ads"], is_deduction=True, pct_gross=_pct(data["ads"], gross)),
            DRELineItem(key="margem_contribuicao", label="(=) MARGEM DE CONTRIBUICAO", value=data["contribution_margin"], is_result=True, pct_gross=_pct(data["contribution_margin"], gross)),
            DRELineItem(key="margem_contribuicao_percent", label="% Margem de Contribuicao", value=data["contribution_margin_percent"], display_mode="percent"),
        ]

        fixed_items: List[DRELineItem] = [
            DRELineItem(key="gastos_fixos_totais", label="(-) GASTOS FIXOS TOTAIS", value=data["total_fixed"], is_deduction=True)
        ]
        for item in data["fixed_defs"]:
            val = data["fixed_by_sub"].get(item.code, 0.0)
            fixed_items.append(DRELineItem(key=item.code, label=item.label, value=val, is_deduction=True, is_subitem=True, pct_gross=_pct(val, gross)))
        fixed_items.append(DRELineItem(key="ebitda", label="(=) EBITDA (RESULTADO OPERACIONAL)", value=data["ebitda"], is_result=True, pct_gross=_pct(data["ebitda"], gross)))

        fin_items: List[DRELineItem] = [
            DRELineItem(key="despesas_financeiras_totais", label="(-) DESPESAS FINANCEIRAS TOTAIS", value=data["total_financial"], is_deduction=True)
        ]
        for item in data["financial_defs"]:
            val = data["fin_by_sub"].get(item.code, 0.0)
            fin_items.append(DRELineItem(key=item.code, label=item.label, value=val, is_deduction=True, is_subitem=True, pct_gross=_pct(val, gross)))
            for title_item in data.get("fin_titles_by_sub", {}).get(item.code, []):
                fin_items.append(
                    DRELineItem(
                        key=f"{item.code}:{title_item['title']}",
                        label=f"- {title_item['title']}",
                        value=float(title_item["value"]),
                        is_deduction=True,
                        is_subitem=True,
                        pct_gross=_pct(float(title_item["value"]), gross),
                    )
                )
        fin_items.append(DRELineItem(key="lucro_liquido", label="(=) LUCRO LIQUIDO DO EXERCICIO", value=data["net_income"], is_result=True, pct_gross=_pct(data["net_income"], gross)))
        fin_items.append(DRELineItem(key="margem_liquida_real", label="% Margem Liquida Real", value=data["net_margin_percent"], display_mode="percent"))

        return [
            DREBlock(id="revenue", label="1. BLOCO DE RECEITA", items=revenue_items, result_value=data["net_revenue"], result_label="(=) RECEITA LIQUIDA", result_key="receita_liquida", pct_gross=_pct(data["net_revenue"], gross)),
            DREBlock(id="cogs", label="2. BLOCO DO PRODUTO (O Custo da Mercadoria)", items=cogs_items, result_value=data["gross_profit"], result_label="(=) LUCRO BRUTO", result_key="lucro_bruto", pct_gross=_pct(data["gross_profit"], gross)),
            DREBlock(id="variable", label="3. BLOCO DE VENDAS (Despesas Variaveis)", items=variable_items, result_value=data["contribution_margin"], result_label="(=) MARGEM DE CONTRIBUICAO", result_key="margem_contribuicao", pct_gross=_pct(data["contribution_margin"], gross)),
            DREBlock(id="fixed", label="4. BLOCO DE ESTRUTURA (Despesas Fixas Operacionais)", items=fixed_items, result_value=data["ebitda"], result_label="(=) EBITDA (RESULTADO OPERACIONAL)", result_key="ebitda", pct_gross=_pct(data["ebitda"], gross)),
            DREBlock(id="financial", label="5. BLOCO FINANCEIRO (Divida e Capital)", items=fin_items, result_value=data["net_income"], result_label="(=) LUCRO LIQUIDO DO EXERCICIO", result_key="lucro_liquido", pct_gross=_pct(data["net_income"], gross)),
        ]

    @classmethod
    async def get_dre(
        cls,
        session: AsyncSession,
        company_id: int,
        year: Optional[int] = None,
        month: Optional[int] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        taxes_mode: str = "auto",
        exclude_air_fryer: bool = False,
    ) -> DREResponse:
        data = await cls._compute_single(
            session, company_id, year, month, start_date, end_date, taxes_mode, exclude_air_fryer
        )
        gross = data["gross_revenue"]
        blocks = cls._build_blocks(data, gross)

        if start_date and end_date:
            period_label = f"{start_date.strftime('%d/%m/%Y')} - {end_date.strftime('%d/%m/%Y')}"
            res_year = start_date.year
            res_month = start_date.month
        elif year and month:
            period_label = f"{MONTH_NAMES_PT[month]} {year}"
            res_year = year
            res_month = month
        else:
            today = date.today()
            period_label = f"{MONTH_NAMES_PT[today.month]} {today.year}"
            res_year = today.year
            res_month = today.month

        return DREResponse(
            year=res_year,
            month=res_month,
            period_label=period_label,
            gross_revenue=data["gross_revenue"],
            net_revenue=data["net_revenue"],
            gross_profit=data["gross_profit"],
            contribution_margin=data["contribution_margin"],
            ebitda=data["ebitda"],
            net_income=data["net_income"],
            taxes_mode=data["taxes_mode_used"],
            blocks=blocks,
        )

    @classmethod
    async def get_dre_comparative(
        cls,
        session: AsyncSession,
        company_id: int,
        year: int,
        month_start: int,
        month_end: int,
        taxes_mode: str = "auto",
        exclude_air_fryer: bool = False,
    ) -> DREComparativeResponse:
        months = list(range(month_start, month_end + 1))
        all_data: List[Dict] = []
        for month in months:
            all_data.append(await cls._compute_single(
                session=session, 
                company_id=company_id, 
                year=year, 
                month=month, 
                taxes_mode=taxes_mode, 
                exclude_air_fryer=exclude_air_fryer
            ))

        period_labels = [f"{MONTH_NAMES_PT[month]} {year}" for month in months]

        def month_cols_for(extract) -> List[DREMonthColumn]:
            return [
                DREMonthColumn(
                    year=year,
                    month=months[i],
                    period_label=period_labels[i],
                    value=extract(all_data[i]),
                    pct_gross=_pct(extract(all_data[i]), all_data[i]["gross_revenue"]),
                )
                for i in range(len(months))
            ]

        def item_cols(sub_key: str, source_key: str) -> List[DREMonthColumn]:
            return [
                DREMonthColumn(
                    year=year,
                    month=months[i],
                    period_label=period_labels[i],
                    value=all_data[i][source_key].get(sub_key, 0.0),
                    pct_gross=_pct(all_data[i][source_key].get(sub_key, 0.0), all_data[i]["gross_revenue"]),
                )
                for i in range(len(months))
            ]

        comparative_blocks = [
            DREBlockComparative(
                id="revenue",
                label="1. BLOCO DE RECEITA",
                result_label="(=) RECEITA LIQUIDA",
                result_key="receita_liquida",
                items=[
                    DRELineComparative(key="faturamento_bruto", label="(+) Faturamento Bruto Total", months=month_cols_for(lambda d: d["gross_revenue"])),
                    DRELineComparative(key="faturamento_loja_virtual", label="Faturamento Loja Virtual", is_subitem=True, months=month_cols_for(lambda d: d["faturamento_loja_virtual"])),
                    DRELineComparative(key="faturamento_marketplaces", label="Faturamento Marketplaces", is_subitem=True, months=month_cols_for(lambda d: d["faturamento_marketplaces"])),
                    DRELineComparative(key="impostos", label="(-) Impostos", is_deduction=True, months=month_cols_for(lambda d: d["taxes"])),
                    DRELineComparative(key="devolucoes", label="(-) Devolucoes e Cancelamentos", is_deduction=True, months=month_cols_for(lambda d: d["devolucoes"])),
                    DRELineComparative(key="receita_liquida", label="(=) RECEITA LIQUIDA", is_result=True, months=month_cols_for(lambda d: d["net_revenue"])),
                ],
                result_months=month_cols_for(lambda d: d["net_revenue"]),
            ),
            DREBlockComparative(
                id="cogs",
                label="2. BLOCO DO PRODUTO (O Custo da Mercadoria)",
                result_label="(=) LUCRO BRUTO",
                result_key="lucro_bruto",
                items=[
                    DRELineComparative(key="cmv", label="(-) CMV (Custo Mercadoria Vendida)", is_deduction=True, months=month_cols_for(lambda d: d["cmv"])),
                    *[
                        DRELineComparative(
                            key=item.code,
                            label=f"(-) {item.label}",
                            is_deduction=True,
                            months=item_cols(item.code, "cogs_by_sub"),
                        )
                        for item in (all_data[0]["cogs_defs"] if all_data else [])
                    ],
                    DRELineComparative(key="lucro_bruto", label="(=) LUCRO BRUTO", is_result=True, months=month_cols_for(lambda d: d["gross_profit"])),
                    DRELineComparative(key="margem_bruta_percent", label="% Margem Bruta", display_mode="percent", months=month_cols_for(lambda d: d["gross_margin_percent"])),
                ],
                result_months=month_cols_for(lambda d: d["gross_profit"]),
            ),
            DREBlockComparative(
                id="variable",
                label="3. BLOCO DE VENDAS (Despesas Variaveis)",
                result_label="(=) MARGEM DE CONTRIBUICAO",
                result_key="margem_contribuicao",
                items=[
                    DRELineComparative(key="taxas_marketplace", label="(-) Taxas Marketplace / Comissoes", is_deduction=True, months=month_cols_for(lambda d: d["taxas_marketplace"])),
                    DRELineComparative(key="frete", label="(-) Frete de Envio (Expedicao)", is_deduction=True, months=month_cols_for(lambda d: d["frete"])),
                    DRELineComparative(key="ads", label="(-) ADS", is_deduction=True, months=month_cols_for(lambda d: d["ads"])),
                    DRELineComparative(key="margem_contribuicao", label="(=) MARGEM DE CONTRIBUICAO", is_result=True, months=month_cols_for(lambda d: d["contribution_margin"])),
                    DRELineComparative(key="margem_contribuicao_percent", label="% Margem de Contribuicao", display_mode="percent", months=month_cols_for(lambda d: d["contribution_margin_percent"])),
                ],
                result_months=month_cols_for(lambda d: d["contribution_margin"]),
            ),
            DREBlockComparative(
                id="fixed",
                label="4. BLOCO DE ESTRUTURA (Despesas Fixas Operacionais)",
                result_label="(=) EBITDA (RESULTADO OPERACIONAL)",
                result_key="ebitda",
                items=[
                    DRELineComparative(key="gastos_fixos_totais", label="(-) GASTOS FIXOS TOTAIS", is_deduction=True, months=month_cols_for(lambda d: d["total_fixed"])),
                    *[
                        DRELineComparative(key=item.code, label=item.label, is_deduction=True, is_subitem=True, months=item_cols(item.code, "fixed_by_sub"))
                        for item in (all_data[0]["fixed_defs"] if all_data else [])
                    ],
                    DRELineComparative(key="ebitda", label="(=) EBITDA (RESULTADO OPERACIONAL)", is_result=True, months=month_cols_for(lambda d: d["ebitda"])),
                ],
                result_months=month_cols_for(lambda d: d["ebitda"]),
            ),
            DREBlockComparative(
                id="financial",
                label="5. BLOCO FINANCEIRO (Divida e Capital)",
                result_label="(=) LUCRO LIQUIDO DO EXERCICIO",
                result_key="lucro_liquido",
                items=[
                    DRELineComparative(key="despesas_financeiras_totais", label="(-) DESPESAS FINANCEIRAS TOTAIS", is_deduction=True, months=month_cols_for(lambda d: d["total_financial"])),
                    *[
                        DRELineComparative(key=item.code, label=item.label, is_deduction=True, is_subitem=True, months=item_cols(item.code, "fin_by_sub"))
                        for item in (all_data[0]["financial_defs"] if all_data else [])
                    ],
                    DRELineComparative(key="lucro_liquido", label="(=) LUCRO LIQUIDO DO EXERCICIO", is_result=True, months=month_cols_for(lambda d: d["net_income"])),
                    DRELineComparative(key="margem_liquida_real", label="% Margem Liquida Real", display_mode="percent", months=month_cols_for(lambda d: d["net_margin_percent"])),
                ],
                result_months=month_cols_for(lambda d: d["net_income"]),
            ),
        ]

        return DREComparativeResponse(
            year=year,
            month_start=month_start,
            month_end=month_end,
            period_labels=period_labels,
            blocks=comparative_blocks,
        )

    # -----------------------------------------------------------------------
    # DRE Period Closing & Supervisory Approval Lifecycle
    # -----------------------------------------------------------------------

    @classmethod
    async def get_period_closing(
        cls,
        session: AsyncSession,
        company_id: int,
        year: int,
        month: int,
    ) -> Optional[DREPeriodClosing]:
        stmt = select(DREPeriodClosing).where(
            DREPeriodClosing.company_id == company_id,
            DREPeriodClosing.year == year,
            DREPeriodClosing.month == month,
        )
        result = await session.execute(stmt)
        return result.scalars().first()

    @classmethod
    async def get_or_create_period_closing(
        cls,
        session: AsyncSession,
        company_id: int,
        year: int,
        month: int,
    ) -> DREPeriodClosing:
        closing = await cls.get_period_closing(session, company_id, year, month)
        if not closing:
            closing = DREPeriodClosing(
                company_id=company_id,
                year=year,
                month=month,
                status="draft",
            )
            session.add(closing)
            await session.flush()
        return closing

    @classmethod
    async def list_year_closings(
        cls,
        session: AsyncSession,
        company_id: int,
        year: int,
    ) -> List[DREYearSummaryItem]:
        stmt = select(DREPeriodClosing).where(
            DREPeriodClosing.company_id == company_id,
            DREPeriodClosing.year == year,
        )
        result = await session.execute(stmt)
        closings_by_month = {c.month: c for c in result.scalars().all()}

        items: List[DREYearSummaryItem] = []
        for month in range(1, 13):
            closing = closings_by_month.get(month)
            status = closing.status if closing else "draft"
            month_label = MONTH_NAMES_PT[month] if 1 <= month < len(MONTH_NAMES_PT) else f"Mês {month}"
            items.append(
                DREYearSummaryItem(
                    year=year,
                    month=month,
                    month_name=month_label,
                    status=status,
                    net_revenue=float(closing.net_revenue_snapshot) if closing and closing.net_revenue_snapshot is not None else None,
                    net_income=float(closing.net_profit_snapshot) if closing and closing.net_profit_snapshot is not None else None,
                    profit_margin=float(closing.margin_snapshot) if closing and closing.margin_snapshot is not None else None,
                    closing=DREPeriodClosingResponse.model_validate(closing) if closing else None,
                )
            )
        return items

    @classmethod
    async def submit_for_review(
        cls,
        session: AsyncSession,
        company_id: int,
        year: int,
        month: int,
        *,
        actor_id: str,
        actor_name: Optional[str] = None,
        notes: Optional[str] = None,
        exclude_air_fryer: bool = False,
    ) -> DREPeriodClosing:
        closing = await cls.get_or_create_period_closing(session, company_id, year, month)
        if closing.status == "presented":
            raise ValueError("Esta DRE já foi apresentada e está travada.")
        if closing.status == "in_review":
            raise ValueError("Esta DRE já está em processo de revisão.")

        # Compute current DRE numbers for snapshot
        computed = await cls._compute_single(
            session=session,
            company_id=company_id,
            year=year,
            month=month,
            taxes_mode="auto",
            exclude_air_fryer=exclude_air_fryer,
        )

        closing.status = "in_review"
        closing.submitted_by = actor_id
        closing.submitted_by_name = actor_name
        closing.submitted_at = utcnow()
        closing.review_decision = None
        if notes:
            closing.review_notes = notes

        # Update snapshot
        closing.net_revenue_snapshot = Decimal(str(round(computed["net_revenue"], 2)))
        closing.net_profit_snapshot = Decimal(str(round(computed["net_income"], 2)))
        closing.margin_snapshot = Decimal(str(round(computed["net_margin_percent"], 2)))
        closing.updated_at = utcnow()

        session.add(closing)
        await session.flush()
        return closing

    @classmethod
    async def decide_review(
        cls,
        session: AsyncSession,
        company_id: int,
        year: int,
        month: int,
        *,
        decision: str,
        notes: Optional[str] = None,
        actor_id: str,
        actor_name: Optional[str] = None,
        is_admin: bool = False,
    ) -> DREPeriodClosing:
        closing = await cls.get_period_closing(session, company_id, year, month)
        if not closing or closing.status not in {"in_review", "approved", "changes_requested"}:
            if not closing and decision == "reopen":
                closing = await cls.get_or_create_period_closing(session, company_id, year, month)
            else:
                raise ValueError("Não há uma revisão pendente ou ativa para este período da DRE.")

        if closing.status == "presented":
            raise ValueError("Esta DRE já foi apresentada e não pode ser alterada sem reabertura.")

        if not is_admin and actor_id and closing.submitted_by == actor_id and decision == "approve":
            raise PermissionError("A pessoa que preparou e enviou a DRE não pode autoaprovar.")

        if decision == "approve":
            closing.status = "approved"
            closing.review_decision = "approved"
        elif decision == "changes_requested":
            closing.status = "changes_requested"
            closing.review_decision = "changes_requested"
        elif decision == "reopen":
            closing.status = "draft"
            closing.review_decision = "reopened"
        else:
            raise ValueError(f"Decisão inválida: {decision}")

        closing.reviewed_by = actor_id
        closing.reviewed_by_name = actor_name
        closing.reviewed_at = utcnow()
        if notes:
            closing.review_notes = notes
        closing.updated_at = utcnow()

        session.add(closing)
        await session.flush()
        return closing

    @classmethod
    async def mark_as_presented(
        cls,
        session: AsyncSession,
        company_id: int,
        year: int,
        month: int,
        *,
        actor_id: str,
        actor_name: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> DREPeriodClosing:
        closing = await cls.get_period_closing(session, company_id, year, month)
        if not closing or closing.status != "approved":
            raise ValueError("A DRE precisa estar previamente aprovada para ser marcada como apresentada.")

        closing.status = "presented"
        closing.presented_by = actor_id
        closing.presented_by_name = actor_name
        closing.presented_at = utcnow()
        if notes:
            closing.review_notes = f"{closing.review_notes}\n[Apresentação]: {notes}" if closing.review_notes else notes
        closing.updated_at = utcnow()

        session.add(closing)
        await session.flush()
        return closing

