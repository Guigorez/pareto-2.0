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
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.config.models import AppConfig
from app.modules.finance.marketplace.models import MarketplaceSalesRecord
from app.modules.finance.models import DRESubcategoryDefinition, FinancialPosting
from app.modules.refunds.models import Refund
from app.modules.sales.models import AdSpend, Sale, SaleItem

from .dre_schemas import (
    DREBlock,
    DREBlockComparative,
    DREComparativeResponse,
    DRELineComparative,
    DRELineItem,
    DREMonthColumn,
    DREResponse,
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
    {"code": "lisa_fixo", "label": "Logistica: Lisa Fixo", "block": "fixed", "sort_order": 10},
    {"code": "salarios", "label": "Pessoal: Salarios Animoshop", "block": "fixed", "sort_order": 20},
    {"code": "pagamento_terceiros", "label": "Pagamento de Terceiros", "block": "fixed", "sort_order": 30},
    {"code": "tecnologia_sistemas", "label": "Tecnologia e Sistemas", "block": "fixed", "sort_order": 40},
    {"code": "outras_despesas_admin", "label": "Outras Despesas Admin", "block": "fixed", "sort_order": 50},
    {"code": "juros_pronampe_caixa", "label": "Juros Pronampe Caixa", "block": "financial", "sort_order": 10},
    {"code": "juros_pronampe_santander", "label": "Juros Pronampe Santander", "block": "financial", "sort_order": 20},
    {"code": "juros_bndes_santander", "label": "Juros BNDES Santander", "block": "financial", "sort_order": 30},
    {"code": "juros_emprestimo_caixa_fgi", "label": "Juros Emprestimo Caixa FGI", "block": "financial", "sort_order": 40},
    {"code": "outras_despesas_financeiras", "label": "Outros custos financeiros", "block": "financial", "sort_order": 50},
    {"code": "juros_pronampe", "label": "Juros Pronampe (Legado)", "block": "financial", "sort_order": 60},
]

MARKETPLACE_CHANNEL_TOKENS = (
    "SHOPEE",
    "ML",
    "MERCADO LIVRE",
    "AMAZON",
    "OLIST",
    "MAGALU",
    "MADEIRA MADEIRA",
    "VIA VAREJO",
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
        grouped: Dict[str, List[DRESubcategoryDefinition]] = {"cogs": [], "fixed": [], "financial": []}
        for item in active:
            if item.block in grouped:
                grouped[item.block].append(item)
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
        return (channel or "").upper().replace(" ANIMO SHOP", "").strip()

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
    async def _get_configs(session: AsyncSession, company_id: int) -> Dict[str, float]:
        stmt = select(AppConfig).where(AppConfig.company_id == company_id)
        result = await session.execute(stmt)
        configs_raw = result.scalars().all()
        config_map: Dict[str, str] = {c.key: c.value for c in configs_raw}

        marketplace_commissions: Dict[str, float] = {}
        for key, val in config_map.items():
            if key.startswith("marketplace_") and key.endswith("_commission"):
                channel = key[len("marketplace_") : -len("_commission")].upper()
                marketplace_commissions[channel] = DREService._normalize_rate(val, 0.175)

        return {
            "taxes_percent": DREService._normalize_rate(
                config_map.get("taxes_percent", "0.108"), 0.108
            ),
            "commission_percent": DREService._normalize_rate(
                config_map.get("commission_percent", "0.175"), 0.175
            ),
            **{f"commission_{ch}": v for ch, v in marketplace_commissions.items()},
        }

    @staticmethod
    async def _get_period_bounds(year: int, month: int) -> Tuple[date, date]:
        first_day = date(year, month, 1)
        last_day = date(year, month, calendar.monthrange(year, month)[1])
        return first_day, last_day

    @staticmethod
    async def _compute_single(
        session: AsyncSession,
        company_id: int,
        year: int,
        month: int,
        taxes_mode: str = "auto",
    ) -> Dict:
        first_day, last_day = await DREService._get_period_bounds(year, month)
        configs = await DREService._get_configs(session, company_id)
        dynamic_subcategories = await DREService._get_dynamic_subcategories(session, company_id)
        cogs_defs = dynamic_subcategories["cogs"]
        fixed_defs = dynamic_subcategories["fixed"]
        financial_defs = dynamic_subcategories["financial"]

        rev_stmt = select(func.coalesce(func.sum(Sale.total_value), 0.0)).where(
            Sale.company_id == company_id,
            Sale.issue_date >= first_day,
            Sale.issue_date <= last_day,
        )
        gross_revenue = float((await session.execute(rev_stmt)).scalar())

        taxes_estimated = gross_revenue * configs["taxes_percent"]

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
                Refund.status == "APPROVED",
                Refund.request_date >= first_day,
                Refund.request_date <= last_day,
            )
            devolucoes = float((await session.execute(ref_stmt)).scalar())
        else:
            devolucoes = 0.0

        net_revenue = gross_revenue - taxes - devolucoes

        cmv_stmt = select(func.coalesce(func.sum(Sale.total_cost), 0.0)).where(
            Sale.company_id == company_id,
            Sale.issue_date >= first_day,
            Sale.issue_date <= last_day,
        )
        cmv = float((await session.execute(cmv_stmt)).scalar())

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

        gross_profit = net_revenue - cmv - lisa_variavel

        channel_stmt = (
            select(
                Sale.channel,
                func.coalesce(func.sum(Sale.total_value), 0.0).label("channel_revenue"),
            )
            .where(
                Sale.company_id == company_id,
                Sale.issue_date >= first_day,
                Sale.issue_date <= last_day,
            )
            .group_by(Sale.channel)
        )
        channel_rows = (await session.execute(channel_stmt)).all()

        faturamento_marketplaces = 0.0
        for row in channel_rows:
            if DREService._is_marketplace_channel(row.channel):
                faturamento_marketplaces += float(row.channel_revenue)
        faturamento_loja_virtual = gross_revenue - faturamento_marketplaces

        marketplace_month_label = MONTH_NAMES_PT[month]
        actual_marketplace_stmt = select(
            func.coalesce(func.sum(MarketplaceSalesRecord.comissoes), 0.0).label("comissoes"),
            func.coalesce(func.sum(MarketplaceSalesRecord.frete), 0.0).label("frete"),
        ).where(
            MarketplaceSalesRecord.company_id == company_id,
            MarketplaceSalesRecord.ano == year,
            MarketplaceSalesRecord.mes == marketplace_month_label,
        )
        actual_marketplace_row = (await session.execute(actual_marketplace_stmt)).one()
        taxas_marketplace_actual = abs(float(actual_marketplace_row.comissoes or 0.0))
        frete_actual = abs(float(actual_marketplace_row.frete or 0.0))

        sales_stmt = select(
            Sale.id,
            Sale.channel,
            Sale.total_value,
            Sale.freight_value,
            Sale.real_freight,
        ).where(
            Sale.company_id == company_id,
            Sale.issue_date >= first_day,
            Sale.issue_date <= last_day,
        )
        sales_rows = (await session.execute(sales_stmt)).all()
        sale_ids = [row.id for row in sales_rows]

        sale_items_by_sale: Dict[int, List] = {}
        if sale_ids:
            sale_items_stmt = select(
                SaleItem.sale_id,
                SaleItem.quantity,
                SaleItem.price,
                SaleItem.real_commission,
            ).where(
                SaleItem.company_id == company_id,
                SaleItem.sale_id.in_(sale_ids),
            )
            for item_row in (await session.execute(sale_items_stmt)).all():
                sale_items_by_sale.setdefault(item_row.sale_id, []).append(item_row)

        taxas_marketplace_estimated = 0.0
        frete_estimated = 0.0
        taxas_marketplace_hybrid = 0.0
        frete_hybrid = 0.0

        for row in sales_rows:
            channel = DREService._normalize_channel_name(row.channel)
            rate = configs.get(f"commission_{channel}", configs["commission_percent"])

            estimated_freight = float(row.freight_value or 0)
            frete_estimated += estimated_freight
            if row.real_freight is not None:
                frete_hybrid += abs(float(row.real_freight or 0))
            else:
                frete_hybrid += estimated_freight

            item_rows = sale_items_by_sale.get(row.id, [])
            if item_rows:
                for item in item_rows:
                    item_total = float(item.quantity or 0) * float(item.price or 0)
                    estimated_commission = item_total * rate
                    taxas_marketplace_estimated += estimated_commission
                    if item.real_commission is not None:
                        taxas_marketplace_hybrid += abs(float(item.real_commission or 0))
                    else:
                        taxas_marketplace_hybrid += estimated_commission
            else:
                estimated_sale_commission = float(row.total_value or 0) * rate
                taxas_marketplace_estimated += estimated_sale_commission
                taxas_marketplace_hybrid += estimated_sale_commission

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
        ads = float((await session.execute(ads_stmt)).scalar())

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
        financial_codes = [item.code for item in financial_defs]
        if financial_codes:
            fin_stmt = (
                select(
                    FinancialPosting.dre_subcategory,
                    func.coalesce(func.sum(FinancialPosting.amount), 0.0).label("total"),
                )
                .where(
                    FinancialPosting.company_id == company_id,
                    FinancialPosting.type == "payable",
                    FinancialPosting.dre_subcategory.in_(financial_codes),
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date)
                    >= first_day,
                    func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date)
                    <= last_day,
                )
                .group_by(FinancialPosting.dre_subcategory)
            )
            fin_rows = (await session.execute(fin_stmt)).all()
            fin_by_sub = {row.dre_subcategory: float(row.total) for row in fin_rows}

        total_financial = sum(fin_by_sub.values())
        net_income = ebitda - total_financial

        gross_margin_percent = DREService._safe_percent(gross_profit, net_revenue)
        contribution_margin_percent = DREService._safe_percent(contribution_margin, gross_revenue)
        net_margin_percent = DREService._safe_percent(net_income, gross_revenue)

        return {
            "gross_revenue": gross_revenue,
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
            "contribution_margin": contribution_margin,
            "contribution_margin_percent": contribution_margin_percent,
            "fixed_by_sub": fixed_by_sub,
            "total_fixed": total_fixed,
            "ebitda": ebitda,
            "fin_by_sub": fin_by_sub,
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
        year: int,
        month: int,
        taxes_mode: str = "auto",
    ) -> DREResponse:
        data = await cls._compute_single(session, company_id, year, month, taxes_mode)
        gross = data["gross_revenue"]
        blocks = cls._build_blocks(data, gross)

        return DREResponse(
            year=year,
            month=month,
            period_label=f"{MONTH_NAMES_PT[month]} {year}",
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
    ) -> DREComparativeResponse:
        months = list(range(month_start, month_end + 1))
        all_data: List[Dict] = []
        for month in months:
            all_data.append(await cls._compute_single(session, company_id, year, month, taxes_mode))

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
