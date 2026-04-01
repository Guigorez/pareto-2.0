"""
DRE Service — Demonstrativo de Resultado do Exercício.

Aggregates data from multiple sources to build the income statement:
  - Block 1 (Revenue):   sales.total_value, taxes (config), refunds
  - Block 2 (COGS):      sales.total_cost, lisa_variavel (deferred → 0)
  - Block 3 (Variable):  marketplace commissions, freight, ad_spend
  - Block 4 (Fixed):     financial_postings by dre_subcategory (fixed group)
  - Block 5 (Financial): financial_postings by dre_subcategory (financial group)
"""
from __future__ import annotations

import calendar
from datetime import date
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func, select, and_, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.sales.models import Sale, SaleItem, AdSpend
from app.modules.refunds.models import Refund
from app.modules.finance.models import FinancialPosting
from app.modules.config.models import AppConfig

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
    "", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
]

# DRE subcategories that belong to Block 4 (Fixed expenses)
FIXED_SUBCATEGORIES = {
    "salarios",
    "pagamento_terceiros",
    "tecnologia_sistemas",
    "lisa_fixo",
    "outras_despesas_admin",
}

# DRE subcategories that belong to Block 5 (Financial expenses)
FINANCIAL_SUBCATEGORIES = {
    "juros_pronampe_caixa",
    "juros_pronampe_santander",
    "juros_bndes_santander",
    "juros_emprestimo_caixa_fgi",
    "juros_pronampe",
    "outras_despesas_financeiras",
}

# Human-readable labels for each dre_subcategory
DRE_SUBCATEGORY_LABELS: Dict[str, str] = {
    "salarios": "Pessoal: Salários Animoshop",
    "pagamento_terceiros": "Pagamento de Terceiros",
    "tecnologia_sistemas": "Tecnologia e Sistemas",
    "lisa_fixo": "Logística: Lisa Fixo",
    "outras_despesas_admin": "Outras Despesas Admin",
    "juros_pronampe_caixa": "Juros Pronampe Caixa",
    "juros_pronampe_santander": "Juros Pronampe Santander",
    "juros_bndes_santander": "Juros BNDES Santander",
    "juros_emprestimo_caixa_fgi": "Juros Empréstimo Caixa FGI",
    "juros_pronampe": "Juros Pronampe (Legado)",
    "outras_despesas_financeiras": "Outros custos financeiros",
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
)


def _pct(value: float, gross: float) -> Optional[float]:
    if gross == 0:
        return None
    return round(abs(value) / gross * 100, 2)


class DREService:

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
        """Load financial config values from AppConfig."""
        stmt = select(AppConfig).where(AppConfig.company_id == company_id)
        result = await session.execute(stmt)
        configs_raw = result.scalars().all()
        config_map: Dict[str, str] = {c.key: c.value for c in configs_raw}

        # Per-marketplace commission overrides (e.g. marketplace_SHOPEE_commission)
        marketplace_commissions: Dict[str, float] = {}
        for key, val in config_map.items():
            if key.startswith("marketplace_") and key.endswith("_commission"):
                channel = key[len("marketplace_"):-len("_commission")].upper()
                marketplace_commissions[channel] = DREService._normalize_rate(val, 0.175)

        return {
            "taxes_percent": DREService._normalize_rate(config_map.get("taxes_percent", "0.108"), 0.108),
            "commission_percent": DREService._normalize_rate(config_map.get("commission_percent", "0.175"), 0.175),
            **{f"commission_{ch}": v for ch, v in marketplace_commissions.items()},
        }

    @staticmethod
    async def _get_period_bounds(year: int, month: int) -> Tuple[date, date]:
        """Return (first_day, last_day) for a given year/month."""
        first_day = date(year, month, 1)
        last_day = date(year, month, calendar.monthrange(year, month)[1])
        return first_day, last_day

    @staticmethod
    async def _compute_single(
        session: AsyncSession,
        company_id: int,
        year: int,
        month: int,
        taxes_mode: str = "auto",  # "auto" | "estimated" | "actual"
    ) -> Dict:
        """
        Compute all DRE raw numbers for a single month.
        Returns a flat dict with all monetary values.

        taxes_mode:
          "auto"      → use actual (impostos_real posting) when > 0, else estimated
          "estimated" → always use taxes_percent × gross_revenue
          "actual"    → always use the impostos_real posting total (may be 0)
        """
        first_day, last_day = await DREService._get_period_bounds(year, month)
        configs = await DREService._get_configs(session, company_id)

        # ── Block 1: Revenue ──────────────────────────────────────────────

        # Gross revenue — sum of all sale totals in period
        rev_stmt = select(
            func.coalesce(func.sum(Sale.total_value), 0.0)
        ).where(
            Sale.company_id == company_id,
            Sale.issue_date >= first_day,
            Sale.issue_date <= last_day,
        )
        gross_revenue: float = float((await session.execute(rev_stmt)).scalar())

        # Taxes estimated = gross_revenue × taxes_percent
        taxes_estimated: float = gross_revenue * configs["taxes_percent"]

        # Taxes actual = sum of postings with dre_subcategory = "impostos_real"
        taxes_real_stmt = select(
            func.coalesce(func.sum(FinancialPosting.amount), 0.0)
        ).where(
            FinancialPosting.company_id == company_id,
            FinancialPosting.type == "payable",
            FinancialPosting.dre_subcategory == "impostos_real",
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) >= first_day,
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) <= last_day,
        )
        taxes_actual: float = float((await session.execute(taxes_real_stmt)).scalar())

        # Resolve which value to use and record the mode
        if taxes_mode == "estimated":
            taxes = taxes_estimated
            taxes_mode_used = "estimated"
        elif taxes_mode == "actual":
            taxes = taxes_actual
            taxes_mode_used = "actual"
        else:  # "auto"
            if taxes_actual > 0:
                taxes = taxes_actual
                taxes_mode_used = "actual"
            else:
                taxes = taxes_estimated
                taxes_mode_used = "estimated"

        # Devoluções — sum of approved refunds in period (filter by request_date)
        if await DREService._table_exists(session, "refunds"):
            ref_stmt = select(
                func.coalesce(func.sum(Refund.amount), 0.0)
            ).where(
                Refund.status == "APPROVED",
                Refund.request_date >= first_day,
                Refund.request_date <= last_day,
            )
            devolucoes = float((await session.execute(ref_stmt)).scalar())
        else:
            devolucoes = 0.0

        net_revenue = gross_revenue - taxes - devolucoes

        # ── Block 2: COGS ─────────────────────────────────────────────────

        cmv_stmt = select(
            func.coalesce(func.sum(Sale.total_cost), 0.0)
        ).where(
            Sale.company_id == company_id,
            Sale.issue_date >= first_day,
            Sale.issue_date <= last_day,
        )
        cmv: float = float((await session.execute(cmv_stmt)).scalar())

        lisa_variavel_stmt = select(
            func.coalesce(func.sum(FinancialPosting.amount), 0.0)
        ).where(
            FinancialPosting.company_id == company_id,
            FinancialPosting.type == "payable",
            FinancialPosting.dre_subcategory == "lisa_variavel",
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) >= first_day,
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) <= last_day,
        )
        lisa_variavel: float = float((await session.execute(lisa_variavel_stmt)).scalar())

        gross_profit = net_revenue - cmv - lisa_variavel

        # ── Block 3: Variable expenses ────────────────────────────────────

        # Marketplace commissions — sum per channel, respecting per-channel overrides
        channel_stmt = select(
            Sale.channel,
            func.coalesce(func.sum(Sale.total_value), 0.0).label("channel_revenue")
        ).where(
            Sale.company_id == company_id,
            Sale.issue_date >= first_day,
            Sale.issue_date <= last_day,
        ).group_by(Sale.channel)
        channel_rows = (await session.execute(channel_stmt)).all()

        faturamento_marketplaces = 0.0
        for row in channel_rows:
            if DREService._is_marketplace_channel(row.channel):
                faturamento_marketplaces += float(row.channel_revenue)
        faturamento_loja_virtual = gross_revenue - faturamento_marketplaces

        # Variable costs use real consolidated marketplace values whenever available.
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

        taxas_marketplace: float = 0.0
        frete: float = 0.0
        for row in sales_rows:
            channel = DREService._normalize_channel_name(row.channel)
            rate = configs.get(f"commission_{channel}", configs["commission_percent"])

            # Freight consolidated in marketplace module is stored as negative cost.
            if row.real_freight is not None:
                frete += abs(float(row.real_freight or 0))
            else:
                frete += float(row.freight_value or 0)

            item_rows = sale_items_by_sale.get(row.id, [])
            if item_rows:
                for item in item_rows:
                    if item.real_commission is not None:
                        taxas_marketplace += abs(float(item.real_commission or 0))
                    else:
                        item_total = float(item.quantity or 0) * float(item.price or 0)
                        taxas_marketplace += item_total * rate
            else:
                taxas_marketplace += float(row.total_value or 0) * rate

        # ADS spend
        ads_stmt = select(
            func.coalesce(func.sum(AdSpend.spent), 0.0)
        ).where(
            AdSpend.company_id == company_id,
            AdSpend.spend_date >= first_day,
            AdSpend.spend_date <= last_day,
        )
        ads: float = float((await session.execute(ads_stmt)).scalar())

        contribution_margin = gross_profit - taxas_marketplace - frete - ads

        # ── Block 4: Fixed expenses ───────────────────────────────────────

        # Sum payable postings by dre_subcategory for fixed group
        fixed_stmt = select(
            FinancialPosting.dre_subcategory,
            func.coalesce(func.sum(FinancialPosting.amount), 0.0).label("total")
        ).where(
            FinancialPosting.company_id == company_id,
            FinancialPosting.type == "payable",
            FinancialPosting.dre_subcategory.in_(list(FIXED_SUBCATEGORIES)),
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) >= first_day,
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) <= last_day,
        ).group_by(FinancialPosting.dre_subcategory)
        fixed_rows = (await session.execute(fixed_stmt)).all()
        fixed_by_sub: Dict[str, float] = {row.dre_subcategory: float(row.total) for row in fixed_rows}

        total_fixed = sum(fixed_by_sub.values())
        ebitda = contribution_margin - total_fixed

        # ── Block 5: Financial expenses ───────────────────────────────────

        fin_stmt = select(
            FinancialPosting.dre_subcategory,
            func.coalesce(func.sum(FinancialPosting.amount), 0.0).label("total")
        ).where(
            FinancialPosting.company_id == company_id,
            FinancialPosting.type == "payable",
            FinancialPosting.dre_subcategory.in_(list(FINANCIAL_SUBCATEGORIES)),
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) >= first_day,
            func.coalesce(FinancialPosting.competence_date, FinancialPosting.due_date) <= last_day,
        ).group_by(FinancialPosting.dre_subcategory)
        fin_rows = (await session.execute(fin_stmt)).all()
        fin_by_sub: Dict[str, float] = {row.dre_subcategory: float(row.total) for row in fin_rows}

        total_financial = sum(fin_by_sub.values())
        net_income = ebitda - total_financial

        gross_margin_percent = DREService._safe_percent(gross_profit, net_revenue)
        contribution_margin_percent = DREService._safe_percent(
            contribution_margin,
            gross_revenue,
        )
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
            "total_financial": total_financial,
            "net_income": net_income,
            "net_margin_percent": net_margin_percent,
        }

    @staticmethod
    def _build_blocks(data: Dict, gross: float) -> List[DREBlock]:
        """Build the 5 DRE blocks from computed raw values."""
        blocks: List[DREBlock] = []

        # ── Block 1: Revenue ──────────────────────────────────────────────
        blocks.append(DREBlock(
            id="revenue",
            label="1. BLOCO DE RECEITA",
            items=[
                DRELineItem(
                    key="faturamento_bruto",
                    label="(+) Faturamento Bruto Total",
                    value=data["gross_revenue"],
                    pct_gross=_pct(data["gross_revenue"], gross),
                ),
                DRELineItem(
                    key="faturamento_loja_virtual",
                    label="Faturamento Loja Virtual",
                    value=data["faturamento_loja_virtual"],
                    is_subitem=True,
                ),
                DRELineItem(
                    key="faturamento_marketplaces",
                    label="Faturamento Marketplaces",
                    value=data["faturamento_marketplaces"],
                    is_subitem=True,
                ),
                DRELineItem(
                    key="impostos",
                    label="(-) Impostos",
                    value=data["taxes"],
                    is_deduction=True,
                    pct_gross=_pct(data["taxes"], gross),
                ),
                DRELineItem(
                    key="devolucoes",
                    label="(-) Devoluções e Cancelamentos",
                    value=data["devolucoes"],
                    is_deduction=True,
                    pct_gross=_pct(data["devolucoes"], gross),
                ),
            ],
            result_value=data["net_revenue"],
            result_label="= Receita Líquida",
            result_key="receita_liquida",
            pct_gross=_pct(data["net_revenue"], gross),
        ))

        # ── Block 2: COGS ─────────────────────────────────────────────────
        blocks.append(DREBlock(
            id="cogs",
            label="2. BLOCO DO PRODUTO (Custo da Mercadoria)",
            items=[
                DRELineItem(
                    key="cmv",
                    label="(-) CMV (Custo da Mercadoria Vendida)",
                    value=data["cmv"],
                    is_deduction=True,
                    pct_gross=_pct(data["cmv"], gross),
                ),
                DRELineItem(
                    key="lisa_variavel",
                    label="(-) Lisa Variável",
                    value=data["lisa_variavel"],
                    is_deduction=True,
                    pct_gross=_pct(data["lisa_variavel"], gross),
                ),
                DRELineItem(
                    key="margem_bruta_percent",
                    label="% Margem Bruta",
                    value=data["gross_margin_percent"],
                    display_mode="percent",
                ),
            ],
            result_value=data["gross_profit"],
            result_label="= Lucro Bruto",
            result_key="lucro_bruto",
            pct_gross=_pct(data["gross_profit"], gross),
        ))

        # ── Block 3: Variable ─────────────────────────────────────────────
        blocks.append(DREBlock(
            id="variable",
            label="3. BLOCO DE VENDAS (Despesas Variáveis)",
            items=[
                DRELineItem(
                    key="taxas_marketplace",
                    label="(-) Taxas Marketplace / Comissões",
                    value=data["taxas_marketplace"],
                    is_deduction=True,
                    pct_gross=_pct(data["taxas_marketplace"], gross),
                ),
                DRELineItem(
                    key="frete",
                    label="(-) Frete de Envio (Expedição)",
                    value=data["frete"],
                    is_deduction=True,
                    pct_gross=_pct(data["frete"], gross),
                ),
                DRELineItem(
                    key="ads",
                    label="(-) ADS (Publicidade)",
                    value=data["ads"],
                    is_deduction=True,
                    pct_gross=_pct(data["ads"], gross),
                ),
                DRELineItem(
                    key="margem_contribuicao_percent",
                    label="% Margem de Contribuição",
                    value=data["contribution_margin_percent"],
                    display_mode="percent",
                ),
            ],
            result_value=data["contribution_margin"],
            result_label="= Margem de Contribuição",
            result_key="margem_contribuicao",
            pct_gross=_pct(data["contribution_margin"], gross),
        ))

        # ── Block 4: Fixed ────────────────────────────────────────────────
        fixed_items: List[DRELineItem] = [
            DRELineItem(
                key="gastos_fixos_totais",
                label="(-) GASTOS FIXOS TOTAIS",
                value=data["total_fixed"],
                is_deduction=True,
            )
        ]
        for sub in ["lisa_fixo", "salarios", "pagamento_terceiros", "tecnologia_sistemas", "outras_despesas_admin"]:
            val = data["fixed_by_sub"].get(sub, 0.0)
            fixed_items.append(DRELineItem(
                key=sub,
                label=DRE_SUBCATEGORY_LABELS[sub],
                value=val,
                is_deduction=True,
                is_subitem=True,
                pct_gross=_pct(val, gross),
            ))

        blocks.append(DREBlock(
            id="fixed",
            label="4. BLOCO DE ESTRUTURA (Despesas Fixas Operacionais)",
            items=fixed_items,
            result_value=data["ebitda"],
            result_label="= EBITDA (RESULTADO OPERACIONAL)",
            result_key="ebitda",
            pct_gross=_pct(data["ebitda"], gross),
        ))

        # ── Block 5: Financial ────────────────────────────────────────────
        fin_items: List[DRELineItem] = [
            DRELineItem(
                key="despesas_financeiras_totais",
                label="(-) DESPESAS FINANCEIRAS TOTAIS",
                value=data["total_financial"],
                is_deduction=True,
            )
        ]
        for sub in [
            "juros_pronampe_caixa",
            "juros_pronampe_santander",
            "juros_bndes_santander",
            "juros_emprestimo_caixa_fgi",
            "outras_despesas_financeiras",
            "juros_pronampe",
        ]:
            val = data["fin_by_sub"].get(sub, 0.0)
            fin_items.append(DRELineItem(
                key=sub,
                label=DRE_SUBCATEGORY_LABELS[sub],
                value=val,
                is_deduction=True,
                is_subitem=True,
                pct_gross=_pct(val, gross),
            ))
        fin_items.append(DRELineItem(
            key="margem_liquida_real",
            label="% Margem Líquida Real",
            value=data["net_margin_percent"],
            display_mode="percent",
        ))

        blocks.append(DREBlock(
            id="financial",
            label="5. BLOCO FINANCEIRO (Dívida e Capital)",
            items=fin_items,
            result_value=data["net_income"],
            result_label="= LUCRO LÍQUIDO DO EXERCÍCIO",
            result_key="lucro_liquido",
            pct_gross=_pct(data["net_income"], gross),
        ))

        return blocks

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
        """Build a multi-month comparative DRE for month_start..month_end."""
        months = list(range(month_start, month_end + 1))
        all_data: List[Dict] = []
        for m in months:
            d = await cls._compute_single(session, company_id, year, m, taxes_mode)
            all_data.append(d)

        period_labels = [f"{MONTH_NAMES_PT[m]} {year}" for m in months]

        def month_cols_for(key: str, extract) -> List[DREMonthColumn]:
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

        def item_cols(sub_key: str, is_fixed: bool) -> List[DREMonthColumn]:
            return [
                DREMonthColumn(
                    year=year,
                    month=months[i],
                    period_label=period_labels[i],
                    value=(all_data[i]["fixed_by_sub"] if is_fixed else all_data[i]["fin_by_sub"]).get(sub_key, 0.0),
                    pct_gross=_pct(
                        (all_data[i]["fixed_by_sub"] if is_fixed else all_data[i]["fin_by_sub"]).get(sub_key, 0.0),
                        all_data[i]["gross_revenue"]
                    ),
                )
                for i in range(len(months))
            ]

        comparative_blocks: List[DREBlockComparative] = [
            DREBlockComparative(
                id="revenue",
                label="1. BLOCO DE RECEITA",
                result_label="= Receita Líquida",
                result_key="receita_liquida",
                items=[
                    DRELineComparative(key="faturamento_bruto", label="(+) Faturamento Bruto Total",
                                       months=month_cols_for("gross_revenue", lambda d: d["gross_revenue"])),
                    DRELineComparative(key="faturamento_loja_virtual", label="Faturamento Loja Virtual", is_subitem=True,
                                       months=month_cols_for("faturamento_loja_virtual", lambda d: d["faturamento_loja_virtual"])),
                    DRELineComparative(key="faturamento_marketplaces", label="Faturamento Marketplaces", is_subitem=True,
                                       months=month_cols_for("faturamento_marketplaces", lambda d: d["faturamento_marketplaces"])),
                    DRELineComparative(key="impostos", label="(-) Impostos", is_deduction=True,
                                       months=month_cols_for("taxes", lambda d: d["taxes"])),
                    DRELineComparative(key="devolucoes", label="(-) Devoluções e Cancelamentos", is_deduction=True,
                                       months=month_cols_for("devolucoes", lambda d: d["devolucoes"])),
                ],
                result_months=month_cols_for("net_revenue", lambda d: d["net_revenue"]),
            ),
            DREBlockComparative(
                id="cogs",
                label="2. BLOCO DO PRODUTO (O Custo da Mercadoria)",
                result_label="= Lucro Bruto",
                result_key="lucro_bruto",
                items=[
                    DRELineComparative(key="cmv", label="(-) CMV (Custo Mercadoria Vendida)", is_deduction=True,
                                       months=month_cols_for("cmv", lambda d: d["cmv"])),
                    DRELineComparative(key="lisa_variavel", label="(-) Lisa Variável", is_deduction=True,
                                       months=month_cols_for("lisa_variavel", lambda d: d["lisa_variavel"])),
                    DRELineComparative(key="margem_bruta_percent", label="% Margem Bruta", display_mode="percent",
                                       months=month_cols_for("gross_margin_percent", lambda d: d["gross_margin_percent"])),
                ],
                result_months=month_cols_for("gross_profit", lambda d: d["gross_profit"]),
            ),
            DREBlockComparative(
                id="variable",
                label="3. BLOCO DE VENDAS (Despesas Variáveis)",
                result_label="= Margem de Contribuição",
                result_key="margem_contribuicao",
                items=[
                    DRELineComparative(key="taxas_marketplace", label="(-) Taxas Marketplace / Comissões", is_deduction=True,
                                       months=month_cols_for("taxas_marketplace", lambda d: d["taxas_marketplace"])),
                    DRELineComparative(key="frete", label="(-) Frete de Envio (ExpediÃ§Ã£o)", is_deduction=True,
                                       months=month_cols_for("frete", lambda d: d["frete"])),
                    DRELineComparative(key="ads", label="(-) ADS (Publicidade)", is_deduction=True,
                                       months=month_cols_for("ads", lambda d: d["ads"])),
                    DRELineComparative(key="margem_contribuicao_percent", label="% Margem de ContribuiÃ§Ã£o", display_mode="percent",
                                       months=month_cols_for("contribution_margin_percent", lambda d: d["contribution_margin_percent"])),
                ],
                result_months=month_cols_for("contribution_margin", lambda d: d["contribution_margin"]),
            ),
            DREBlockComparative(
                id="fixed",
                label="4. BLOCO DE ESTRUTURA (Despesas Fixas Operacionais)",
                result_label="= EBITDA (RESULTADO OPERACIONAL)",
                result_key="ebitda",
                items=[
                    DRELineComparative(key="gastos_fixos_totais", label="(-) GASTOS FIXOS TOTAIS", is_deduction=True,
                                       months=month_cols_for("total_fixed", lambda d: d["total_fixed"])),
                    *[
                        DRELineComparative(key=sub, label=DRE_SUBCATEGORY_LABELS[sub], is_deduction=True, is_subitem=True,
                                           months=item_cols(sub, is_fixed=True))
                        for sub in ["lisa_fixo", "salarios", "pagamento_terceiros", "tecnologia_sistemas", "outras_despesas_admin"]
                    ]
                ],
                result_months=month_cols_for("ebitda", lambda d: d["ebitda"]),
            ),
            DREBlockComparative(
                id="financial",
                label="5. BLOCO FINANCEIRO (DÃ­vida e Capital)",
                result_label="= LUCRO LÍQUIDO DO EXERCÍCIO",
                result_key="lucro_liquido",
                items=[
                    DRELineComparative(key="despesas_financeiras_totais", label="(-) DESPESAS FINANCEIRAS TOTAIS", is_deduction=True,
                                       months=month_cols_for("total_financial", lambda d: d["total_financial"])),
                    *[
                        DRELineComparative(key=sub, label=DRE_SUBCATEGORY_LABELS[sub], is_deduction=True, is_subitem=True,
                                           months=item_cols(sub, is_fixed=False))
                        for sub in ["juros_pronampe_caixa", "juros_pronampe_santander", "juros_bndes_santander", "juros_emprestimo_caixa_fgi", "outras_despesas_financeiras", "juros_pronampe"]
                    ],
                    DRELineComparative(key="margem_liquida_real", label="% Margem Líquida Real", display_mode="percent",
                                       months=month_cols_for("net_margin_percent", lambda d: d["net_margin_percent"])),
                ],
                result_months=month_cols_for("net_income", lambda d: d["net_income"]),
            ),
        ]

        return DREComparativeResponse(
            year=year,
            month_start=month_start,
            month_end=month_end,
            period_labels=period_labels,
            blocks=comparative_blocks,
        )
