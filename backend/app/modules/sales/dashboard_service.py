"""
Sales Dashboard Service
=======================
Centralized service for high-performance dashboard calculations.
Supports:
1. Fast path: pre-aggregated metrics from DailySummary when include_products=False.
2. Detailed path: full product Pareto, margin analysis, and geography.
3. Multi-period comparison in a single request (previous period + current month).
4. Thread-safe in-memory caching with TTLCache.
"""

import json
from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple, Union
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlmodel import Session
import structlog

from app.core.cache import TTLCache
from app.modules.sales.analytics_service import AnalyticsService, _normalize_search_text
from app.modules.sales.models import DailySummary, Sale
from app.modules.sales.schemas import (
    ChannelPerformance,
    DailyMetricPoint,
    DashboardComparison,
    DashboardGoalComparison,
    DashboardKPIs,
    DashboardResponse,
    KPISeries,
)
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.services import SalesAnalyticsService

logger = structlog.get_logger("sales.dashboard_service")

# Global dashboard cache: 500 entries, 5 min default TTL
_dashboard_cache: TTLCache[str, DashboardResponse] = TTLCache(maxsize=500, default_ttl=300.0)
DASHBOARD_TIMEZONE = ZoneInfo("America/Bahia")


def get_dashboard_cache() -> TTLCache[str, DashboardResponse]:
    return _dashboard_cache


class DashboardService:
    @classmethod
    def _parse_channels_param(
        cls,
        channels: Optional[Union[str, List[str]]] = None,
        channel: Optional[str] = None,
    ) -> List[str]:
        result: List[str] = []
        if channel and channel.strip():
            for c in channel.split(","):
                if c.strip():
                    result.append(c.strip())
        if channels:
            if isinstance(channels, str):
                for c in channels.split(","):
                    if c.strip():
                        result.append(c.strip())
            elif isinstance(channels, (list, tuple, set)):
                for c in channels:
                    if isinstance(c, str):
                        for sub_c in c.split(","):
                            if sub_c.strip():
                                result.append(sub_c.strip())
        seen = set()
        deduped = []
        for c in result:
            clean_str = cls._clean_channel_name(c)
            norm_search = _normalize_search_text(clean_str)
            if norm_search in ("todos", "all", "todos os canais"):
                continue
            norm = c.strip().upper()
            if norm and norm not in seen:
                seen.add(norm)
                deduped.append(c.strip())
        return deduped

    @staticmethod
    def _build_cache_key(
        company_id: int,
        start_date: date,
        end_date: date,
        include_products: bool,
        include_previous: bool,
        include_month: bool,
        previous_start: Optional[date],
        previous_end: Optional[date],
        product_search: Optional[str] = None,
        channel: Optional[str] = None,
        channels: Optional[Union[str, List[str]]] = None,
        comparison_type: Optional[str] = None,
        include_goal: bool = False,
    ) -> str:
        prod_suffix = f":prod={product_search.strip().lower()}" if product_search and product_search.strip() else ""
        parsed_channels = DashboardService._parse_channels_param(channels=channels, channel=channel)
        chan_suffix = (
            f":chan={','.join(sorted([c.lower() for c in parsed_channels]))}"
            if parsed_channels
            else ""
        )
        cmp_suffix = f":cmp={comparison_type}" if comparison_type else ""
        goal_suffix = f":goal={include_goal}" if include_goal else ""
        return (
            f"dash:{company_id}:{start_date}:{end_date}:"
            f"p={include_products}:prev={include_previous}:m={include_month}:"
            f"ps={previous_start}:pe={previous_end}{prod_suffix}{chan_suffix}{cmp_suffix}{goal_suffix}"
        )

    @staticmethod
    def _resolve_previous_range(
        start_date: date,
        end_date: date,
        previous_start: Optional[date] = None,
        previous_end: Optional[date] = None,
    ) -> Tuple[date, date]:
        if previous_start and previous_end:
            return previous_start, previous_end
        duration_days = (end_date - start_date).days + 1
        calc_end = start_date - timedelta(days=1)
        calc_start = calc_end - timedelta(days=duration_days - 1)
        return calc_start, calc_end

    @staticmethod
    def _resolve_current_month_range(reference_date: date) -> Tuple[date, date]:
        month_start = date(reference_date.year, reference_date.month, 1)
        return month_start, reference_date

    @staticmethod
    def _calculate_from_daily_summary(
        session: Session,
        company_id: int,
        start_date: date,
        end_date: date,
    ) -> Optional[Tuple[DashboardKPIs, KPISeries, List[ChannelPerformance]]]:
        """
        Fast-path calculation: aggregates DailySummary records.
        Returns None if no records exist in the range (caller must fallback).
        """
        import json

        stmt = (
            select(DailySummary)
            .where(
                DailySummary.company_id == company_id,
                DailySummary.summary_date >= start_date,
                DailySummary.summary_date <= end_date,
            )
            .order_by(DailySummary.summary_date.asc())
        )
        try:
            rows: List[DailySummary] = session.execute(stmt).scalars().all()
        except Exception:
            return None
        if not rows:
            return None

        total_rev = sum(r.total_revenue or 0.0 for r in rows)
        total_orders = sum(r.total_orders or 0 for r in rows)
        total_items = sum(getattr(r, "total_items", 0) or 0 for r in rows)
        total_cmv = sum(getattr(r, "total_cmv", 0.0) or 0.0 for r in rows)
        total_difal = sum(getattr(r, "total_difal", 0.0) or 0.0 for r in rows)

        if total_cmv == 0.0 and total_rev > 0.0:
            return None

        gross_profit = total_rev - total_cmv
        net_profit = gross_profit

        avg_ticket = total_rev / total_orders if total_orders > 0 else 0.0
        avg_cost = total_cmv / total_orders if total_orders > 0 else 0.0
        gross_margin = (gross_profit / total_rev * 100.0) if total_rev > 0 else 0.0
        net_margin = gross_margin

        kpis = DashboardKPIs(
            total_revenue=round(total_rev, 2),
            total_orders=total_orders,
            total_items=total_items,
            average_ticket=round(avg_ticket, 2),
            average_cost=round(avg_cost, 2),
            gross_margin_percent=round(gross_margin, 2),
            total_difal=round(total_difal, 2),
            net_profit=round(net_profit, 2),
            net_margin_percent=round(net_margin, 2),
            consolidated_revenue=round(total_rev, 2),
            coverage_pct=100.0 if total_rev > 0 else 0.0,
        )

        # Build series
        series_start = start_date if start_date != end_date else end_date - timedelta(days=6)
        if series_start < start_date:
            extra_stmt = (
                select(DailySummary)
                .where(
                    DailySummary.company_id == company_id,
                    DailySummary.summary_date >= series_start,
                    DailySummary.summary_date < start_date,
                )
                .order_by(DailySummary.summary_date.asc())
            )
            extra_rows = session.execute(extra_stmt).scalars().all()
            all_series_rows = list(extra_rows) + list(rows)
        else:
            all_series_rows = rows

        date_map = {r.summary_date: r for r in all_series_rows}

        rev_series: List[DailyMetricPoint] = []
        orders_series: List[DailyMetricPoint] = []
        ticket_series: List[DailyMetricPoint] = []
        cost_series: List[DailyMetricPoint] = []

        curr = series_start
        while curr <= end_date:
            curr_dt = datetime.combine(curr, datetime.min.time())
            r = date_map.get(curr)
            if r:
                r_rev = float(r.total_revenue or 0.0)
                r_orders = int(r.total_orders or 0)
                r_cmv = float(getattr(r, "total_cmv", 0.0) or 0.0)
                r_ticket = r_rev / r_orders if r_orders > 0 else 0.0
                r_cost = r_cmv / r_orders if r_orders > 0 else 0.0
            else:
                r_rev = 0.0
                r_orders = 0
                r_ticket = 0.0
                r_cost = 0.0

            rev_series.append(DailyMetricPoint(date=curr_dt, value=round(r_rev, 2)))
            orders_series.append(DailyMetricPoint(date=curr_dt, value=r_orders))
            ticket_series.append(DailyMetricPoint(date=curr_dt, value=round(r_ticket, 2)))
            cost_series.append(DailyMetricPoint(date=curr_dt, value=round(r_cost, 2)))
            curr += timedelta(days=1)

        kpi_series = KPISeries(
            total_revenue=rev_series,
            total_orders=orders_series,
            average_ticket=ticket_series,
            average_cost=cost_series,
        )

        # Build channels
        channels_map: Dict[str, Dict[str, Any]] = {}
        for r in rows:
            if not r.channel_breakdown:
                continue
            try:
                cb = (
                    json.loads(r.channel_breakdown)
                    if isinstance(r.channel_breakdown, str)
                    else r.channel_breakdown
                )
                for ch, ch_data in cb.items():
                    clean_name = ch.replace(" ANIMO SHOP", "").strip()
                    if clean_name not in channels_map:
                        channels_map[clean_name] = {"revenue": 0.0, "volume": 0}
                    channels_map[clean_name]["revenue"] += float(ch_data.get("revenue", 0.0) or 0.0)
                    channels_map[clean_name]["volume"] += int(ch_data.get("volume", 0) or 0)
            except Exception:
                pass

        channel_performance: List[ChannelPerformance] = []
        for ch_name, data in sorted(channels_map.items(), key=lambda x: x[1]["revenue"], reverse=True):
            ch_rev = data["revenue"]
            ch_vol = data["volume"]
            share = (ch_rev / total_rev * 100.0) if total_rev > 0 else 0.0
            channel_performance.append(
                ChannelPerformance(
                    channel_name=ch_name,
                    revenue=round(ch_rev, 2),
                    volume=ch_vol,
                    share_percent=round(share, 2),
                )
            )

        return kpis, kpi_series, channel_performance

    @classmethod
    def _filter_sales_by_product(
        cls,
        session: Session,
        sales: List[Sale],
        company_id: int,
        search_tokens: List[str],
        inv_costs: Optional[Dict[str, float]] = None,
        sku_to_material_id: Optional[Dict[str, str]] = None,
    ) -> List[Sale]:
        """
        Filters sales keeping only those that contain items matching search_tokens.
        For matched sales, returns a modified Sale instance with proportional revenue,
        cost, quantity, and filtered item list.
        """
        if not sales or not search_tokens:
            return sales

        sale_ids = [s.id for s in sales if s.id is not None]
        sale_items_map = AnalyticsService._get_sale_items_map(session, sale_ids, company_id)

        filtered_sales: List[Sale] = []
        for sale in sales:
            sale_item_rows = sale_items_map.get(sale.id or 0, [])
            use_raw = not sale_item_rows
            items_to_iter = AnalyticsService._parse_sale_items(sale) if use_raw else sale_item_rows

            if not items_to_iter:
                continue

            item_totals: List[float] = []
            for item in items_to_iter:
                if use_raw:
                    t = float(item.get("total") or 0) or (
                        float(item.get("price") or 0) * float(item.get("quantity") or 0)
                    )
                else:
                    t = float(item.price or 0) * float(item.quantity or 0)
                item_totals.append(t)

            items_revenue_sum = sum(item_totals) or 1.0

            matching_items: List[Dict[str, Any]] = []
            matching_revenue_sum = 0.0
            matching_qty = 0
            matching_cost = 0.0

            for idx, item in enumerate(items_to_iter):
                if use_raw:
                    name = (item.get("name") or "Produto Desconhecido").strip()
                    raw_code = str(item.get("code") or "").strip()
                    qty = float(item.get("quantity") or 0)
                    cost_fb = float(item.get("cost_price") or item.get("cost") or 0)
                    price = float(item.get("price") or 0)
                else:
                    name = (item.name or "Produto Desconhecido").strip()
                    raw_code = str(item.code or "").strip()
                    qty = float(item.quantity or 0)
                    cost_fb = float(item.cost or 0)
                    price = float(item.price or 0)

                code = sku_to_material_id.get(raw_code, raw_code) if sku_to_material_id else raw_code

                item_search_str = f"{name} {code} {raw_code}"
                norm_item = _normalize_search_text(item_search_str)

                if all(token in norm_item for token in search_tokens):
                    item_rev = item_totals[idx]
                    matching_revenue_sum += item_rev
                    matching_qty += int(qty)

                    unit_cost = None
                    if inv_costs:
                        unit_cost = inv_costs.get(code)
                        if unit_cost is None:
                            unit_cost = inv_costs.get(raw_code)
                    if unit_cost is None:
                        unit_cost = cost_fb
                    matching_cost += unit_cost * qty

                    matching_items.append({
                        "code": raw_code or code,
                        "name": name,
                        "quantity": qty,
                        "price": price,
                        "cost": unit_cost,
                        "total": item_rev,
                    })

            if not matching_items:
                continue

            ratio = (matching_revenue_sum / items_revenue_sum) if items_revenue_sum > 0 else 1.0
            ratio = max(0.0, min(1.0, ratio))

            filtered_sale = Sale(
                id=sale.id,
                company_id=sale.company_id,
                erp_order_id=sale.erp_order_id,
                issue_date=sale.issue_date,
                order_hour=sale.order_hour,
                total_value=round(sale.total_value * ratio, 2),
                total_cost=round(matching_cost, 2),
                channel=sale.channel,
                status=sale.status,
                items_count=max(1, matching_qty),
                items=json.dumps(matching_items),
                uf=sale.uf,
                city=sale.city,
                gender=sale.gender,
                freight_value=round((sale.freight_value or 0.0) * ratio, 2),
                difal_amount=round((sale.difal_amount or 0.0) * ratio, 2) if sale.difal_amount is not None else None,
                real_freight=round((sale.real_freight or 0.0) * ratio, 2) if sale.real_freight is not None else None,
                marketplace_order_id=sale.marketplace_order_id,
                consolidated_at=sale.consolidated_at,
                real_ads_cost=round((sale.real_ads_cost or 0.0) * ratio, 2) if sale.real_ads_cost is not None else None,
                ads_consolidated_at=sale.ads_consolidated_at,
                synced_at=sale.synced_at,
            )
            filtered_sale._original_total_value = getattr(sale, "_original_total_value", None) or sale.total_value
            filtered_sale._is_product_filtered = True
            filtered_sales.append(filtered_sale)

        return filtered_sales

    @classmethod
    def _clean_channel_name(cls, raw: Optional[str]) -> str:
        if not raw:
            return ""
        return raw.replace(" ANIMO SHOP", "").strip()

    @classmethod
    def _filter_sales_by_channel(
        cls,
        sales: List[Sale],
        target_channels: Union[str, List[str]],
    ) -> List[Sale]:
        if not sales or not target_channels:
            return sales
        parsed_targets = cls._parse_channels_param(channels=target_channels)
        if not parsed_targets:
            return sales
        norm_targets = [_normalize_search_text(cls._clean_channel_name(tc)) for tc in parsed_targets]
        result: List[Sale] = []
        for s in sales:
            norm_sale_ch = _normalize_search_text(cls._clean_channel_name(s.channel))
            if any(nt == norm_sale_ch or nt in norm_sale_ch for nt in norm_targets):
                result.append(s)
        return result

    @classmethod
    def _calculate_lightweight_period(
        cls,
        session: Session,
        company_id: int,
        start_date: date,
        end_date: date,
        product_search: Optional[str] = None,
        channel: Optional[str] = None,
        channels: Optional[Union[str, List[str]]] = None,
        include_products: bool = True,
    ) -> DashboardComparison:
        """
        Calculates KPIs, series, and channel breakdown for a comparative period.
        Tries DailySummary first when no product_search or channel is given; falls back to Sale table if needed.
        """
        parsed_channels = cls._parse_channels_param(channels=channels, channel=channel)
        has_prod = bool(product_search and product_search.strip())
        has_chan = bool(parsed_channels)

        # Para garantir a simetria de margem com deducoes completas (impostos, comissoes,
        # fretes de marketplace e Ads) e comparabilidade rigorosa entre periodo atual e
        # comparativo, a composicao leve utiliza a mesma consolidacao via get_top_products_v2
        # e get_dashboard_metrics, recorrendo a Sale table como fonte da verdade.
        # Caso nao haja vendas no periodo, mantem-se o fallback seguro para DailySummary se disponivel.

        # Fetch sales data from Sale table
        sales_data = AnalyticsService.get_sales_by_period(
            session, start_date, end_date, company_id
        )
        series_start = start_date if start_date != end_date else end_date - timedelta(days=6)
        series_sales_data = (
            sales_data
            if series_start == start_date
            else AnalyticsService.get_sales_by_period(session, series_start, end_date, company_id)
        )

        inventory_indexes = AnalyticsService._get_inventory_indexes(session, company_id)
        inv_costs, sku_to_material_id = inventory_indexes

        search_tokens = (
            _normalize_search_text(product_search).split()
            if has_prod
            else None
        )

        if search_tokens:
            filtered_sales = cls._filter_sales_by_product(
                session=session,
                sales=sales_data,
                company_id=company_id,
                search_tokens=search_tokens,
                inv_costs=inv_costs,
                sku_to_material_id=sku_to_material_id,
            )
            filtered_series_sales = (
                filtered_sales
                if series_sales_data is sales_data
                else cls._filter_sales_by_product(
                    session=session,
                    sales=series_sales_data,
                    company_id=company_id,
                    search_tokens=search_tokens,
                    inv_costs=inv_costs,
                    sku_to_material_id=sku_to_material_id,
                )
            )
        else:
            filtered_sales = sales_data
            filtered_series_sales = series_sales_data

        if has_chan:
            final_sales = cls._filter_sales_by_channel(filtered_sales, parsed_channels)
            final_series_sales = (
                final_sales
                if filtered_series_sales is filtered_sales
                else cls._filter_sales_by_channel(filtered_series_sales, parsed_channels)
            )
        else:
            final_sales = filtered_sales
            final_series_sales = filtered_series_sales

        missing_cost_ids = [
            s.id
            for s in (*final_sales, *final_series_sales)
            if getattr(s, "id", None) is not None and (getattr(s, "total_cost", 0.0) or 0.0) <= 0
        ]
        fallback_items_map = (
            AnalyticsService._get_sale_items_map(session, list(set(missing_cost_ids)), company_id)
            if missing_cost_ids
            else None
        )
        current_sale_costs = SalesAnalyticsService.calculate_sale_costs(
            final_sales, inv_costs, sale_items_map=fallback_items_map
        )
        series_sale_costs = (
            current_sale_costs
            if final_series_sales is final_sales
            else SalesAnalyticsService.calculate_sale_costs(
                final_series_sales, inv_costs, sale_items_map=fallback_items_map
            )
        )

        kpi_series = SalesAnalyticsService.build_kpi_series(
            final_series_sales,
            series_start,
            end_date,
            inventory_costs=inv_costs,
            sale_costs=series_sale_costs,
        )

        channel_sales = cls._filter_sales_by_channel(sales_data, parsed_channels) if has_chan else sales_data
        prev_top_products_data, prev_total_rev, prev_total_cost, prev_channel_totals = (
            AnalyticsService.get_top_products_v2(
                session=session,
                start_date=start_date,
                end_date=end_date,
                company_id=company_id,
                top_n=1000,
                exclude_air_fryer=False,
                sales_data=channel_sales,
                inventory_indexes=inventory_indexes,
                product_search=product_search,
                channels=parsed_channels if has_chan else None,
            )
        )
        prev_top_products_dicts = [
            p.model_dump() if hasattr(p, "model_dump") else p for p in prev_top_products_data
        ]
        metrics = SalesAnalyticsService.get_dashboard_metrics(
            final_sales,
            prev_top_products_dicts if has_prod else [],
            kpi_series,
            total_revenue_override=prev_total_rev if has_prod else None,
            total_cost_override=prev_total_cost,
            inventory_costs=inv_costs,
            channel_totals_override=prev_channel_totals,
            sale_costs=current_sale_costs,
        )

        if has_chan:
            _, _, _, all_ch_totals = AnalyticsService.get_top_products_v2(
                session=session,
                start_date=start_date,
                end_date=end_date,
                company_id=company_id,
                top_n=1000,
                exclude_air_fryer=False,
                sales_data=sales_data,
                inventory_indexes=inventory_indexes,
                product_search=product_search,
                channels=None,
            )
            chan_perf = SalesAnalyticsService.calculate_channel_performance(
                filtered_sales,
                computed_costs=SalesAnalyticsService.calculate_sale_costs(
                    filtered_sales, inv_costs, sale_items_map=fallback_items_map
                ),
                channel_totals_override=all_ch_totals,
            )
        else:
            chan_perf = metrics.channel_performance

        return DashboardComparison(
            kpis=metrics.kpis,
            kpi_series=metrics.kpi_series,
            channel_performance=chan_perf,
            top_products=prev_top_products_data if include_products else None,
            start_date=start_date,
            end_date=end_date,
        )

    @classmethod
    def get_dashboard(
        cls,
        session: Session,
        company_id: int,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        include_products: bool = True,
        include_previous: bool = False,
        include_month: bool = False,
        previous_start: Optional[date] = None,
        previous_end: Optional[date] = None,
        comparison_type: Optional[str] = None,
        include_goal: bool = False,
        product_search: Optional[str] = None,
        channel: Optional[str] = None,
        channels: Optional[Union[str, List[str]]] = None,
    ) -> DashboardResponse:
        """
        Main entry point for Sales Dashboard calculation with multi-channel support.
        """
        # Dia de negocio em horario de Brasilia: o servidor roda em UTC e, apos 21h BRT,
        # date.today() ja seria o dia seguinte, fazendo o cache de "hoje" durar 24h.
        today = datetime.now(DASHBOARD_TIMEZONE).date()
        if not end_date:
            end_date = today
        if not start_date:
            start_date = end_date

        parsed_channels = cls._parse_channels_param(channels=channels, channel=channel)

        # Resolve same_period_last_year dates if requested and not explicitly provided
        if include_previous and comparison_type == "same_period_last_year" and not previous_start and not previous_end:
            try:
                prev_s = start_date.replace(year=start_date.year - 1)
            except ValueError:
                prev_s = start_date.replace(year=start_date.year - 1, day=28)
            try:
                prev_e = end_date.replace(year=end_date.year - 1)
            except ValueError:
                prev_e = end_date.replace(year=end_date.year - 1, day=28)
            previous_start, previous_end = prev_s, prev_e

        cache_key = cls._build_cache_key(
            company_id,
            start_date,
            end_date,
            include_products,
            include_previous,
            include_month,
            previous_start,
            previous_end,
            product_search=product_search,
            channels=parsed_channels,
            comparison_type=comparison_type,
            include_goal=include_goal,
        )

        cached_response = _dashboard_cache.get(cache_key)
        if cached_response is not None:
            # Return deep-copied response with cached flag set to True
            return cached_response.model_copy(update={"cached": True}, deep=True)

        # Pre-load financial configs for ads_percent
        configs = AnalyticsService._get_financial_configs(session, company_id)
        applied_ads_percent = float(configs.get("ads_percent", 0.0) or 0.0)

        # 1. Primary Period Calculation
        has_product_search = bool(product_search and product_search.strip())
        has_channel_filter = bool(parsed_channels)

        if not include_products and not has_product_search and not has_channel_filter:
            primary_comp = cls._calculate_lightweight_period(
                session, company_id, start_date, end_date
            )
            response = DashboardResponse(
                kpis=primary_comp.kpis,
                top_products=[],
                channel_performance=primary_comp.channel_performance or [],
                kpi_series=primary_comp.kpi_series or KPISeries(
                    total_revenue=[], total_orders=[], average_ticket=[], average_cost=[]
                ),
                city_performance=[],
                state_performance=[],
                applied_ads_percent=applied_ads_percent,
                cached=False,
            )
        else:
            # Full products path (or filtered by product_search or channel)
            series_start = start_date if start_date != end_date else end_date - timedelta(days=6)
            sales_data = AnalyticsService.get_sales_by_period(
                session, start_date, end_date, company_id
            )
            series_sales_data = (
                sales_data
                if series_start == start_date
                else AnalyticsService.get_sales_by_period(
                    session, series_start, end_date, company_id
                )
            )

            inventory_indexes = AnalyticsService._get_inventory_indexes(session, company_id)
            inv_costs, sku_to_material_id = inventory_indexes

            search_tokens = (
                _normalize_search_text(product_search).split()
                if has_product_search
                else None
            )

            if search_tokens:
                filtered_sales = cls._filter_sales_by_product(
                    session=session,
                    sales=sales_data,
                    company_id=company_id,
                    search_tokens=search_tokens,
                    inv_costs=inv_costs,
                    sku_to_material_id=sku_to_material_id,
                )
                filtered_series_sales = (
                    filtered_sales
                    if series_sales_data is sales_data
                    else cls._filter_sales_by_product(
                        session=session,
                        sales=series_sales_data,
                        company_id=company_id,
                        search_tokens=search_tokens,
                        inv_costs=inv_costs,
                        sku_to_material_id=sku_to_material_id,
                    )
                )
            else:
                filtered_sales = sales_data
                filtered_series_sales = series_sales_data

            missing_cost_ids = [
                s.id
                for s in (*filtered_sales, *filtered_series_sales)
                if getattr(s, "id", None) is not None and (getattr(s, "total_cost", 0.0) or 0.0) <= 0
            ]
            fallback_items_map = (
                AnalyticsService._get_sale_items_map(session, list(set(missing_cost_ids)), company_id)
                if missing_cost_ids
                else None
            )
            if has_channel_filter:
                _, _, _, all_ch_totals = AnalyticsService.get_top_products_v2(
                    session=session,
                    start_date=start_date,
                    end_date=end_date,
                    company_id=company_id,
                    top_n=1000,
                    exclude_air_fryer=False,
                    sales_data=sales_data,
                    inventory_indexes=inventory_indexes,
                    product_search=product_search,
                    channels=None,
                )
                base_channel_performance = SalesAnalyticsService.calculate_channel_performance(
                    filtered_sales,
                    computed_costs=SalesAnalyticsService.calculate_sale_costs(
                        filtered_sales, inv_costs, sale_items_map=fallback_items_map
                    ),
                    channel_totals_override=all_ch_totals,
                )
                channel_filtered_sales = cls._filter_sales_by_channel(filtered_sales, parsed_channels)
                channel_filtered_series_sales = (
                    channel_filtered_sales
                    if filtered_series_sales is filtered_sales
                    else cls._filter_sales_by_channel(filtered_series_sales, parsed_channels)
                )
            else:
                base_channel_performance = None
                channel_filtered_sales = filtered_sales
                channel_filtered_series_sales = filtered_series_sales

            current_sale_costs = SalesAnalyticsService.calculate_sale_costs(
                channel_filtered_sales, inv_costs, sale_items_map=fallback_items_map
            )
            series_sale_costs = (
                current_sale_costs
                if channel_filtered_series_sales is channel_filtered_sales
                else SalesAnalyticsService.calculate_sale_costs(
                    channel_filtered_series_sales, inv_costs, sale_items_map=fallback_items_map
                )
            )

            kpi_series = SalesAnalyticsService.build_kpi_series(
                channel_filtered_series_sales,
                series_start,
                end_date,
                inventory_costs=inv_costs,
                sale_costs=series_sale_costs,
            )

            channel_sales = cls._filter_sales_by_channel(sales_data, parsed_channels) if has_channel_filter else sales_data
            top_products_data, total_rev_items, total_cost_items, channel_totals = (
                AnalyticsService.get_top_products_v2(
                    session=session,
                    start_date=start_date,
                    end_date=end_date,
                    company_id=company_id,
                    top_n=1000,
                    exclude_air_fryer=False,
                    sales_data=channel_sales,
                    inventory_indexes=inventory_indexes,
                    product_search=product_search,
                    channels=parsed_channels if has_channel_filter else None,
                )
            )
            top_products_dicts = [
                p.model_dump() if hasattr(p, "model_dump") else p for p in top_products_data
            ]

            metrics = SalesAnalyticsService.get_dashboard_metrics(
                channel_filtered_sales,
                top_products_dicts,
                kpi_series,
                total_revenue_override=total_rev_items if has_product_search else None,
                total_cost_override=total_cost_items,
                inventory_costs=inv_costs,
                channel_totals_override=channel_totals,
                sale_costs=current_sale_costs,
            )

            final_channel_perf = (
                base_channel_performance
                if base_channel_performance is not None
                else metrics.channel_performance
            )

            response = DashboardResponse(
                kpis=metrics.kpis,
                top_products=metrics.top_products,
                channel_performance=final_channel_perf,
                kpi_series=metrics.kpi_series,
                city_performance=metrics.city_performance,
                state_performance=metrics.state_performance,
                applied_ads_percent=applied_ads_percent,
                cached=False,
            )

        # 2. Comparative Periods (if requested)
        if include_previous:
            prev_s, prev_e = cls._resolve_previous_range(
                start_date, end_date, previous_start, previous_end
            )
            response.previous = cls._calculate_lightweight_period(
                session,
                company_id,
                prev_s,
                prev_e,
                product_search=product_search,
                channels=parsed_channels,
                include_products=include_products,
            )
            if include_products and response.previous and response.top_products:
                prev_sales_data = AnalyticsService.get_sales_by_period(
                    session, prev_s, prev_e, company_id
                )
                if has_channel_filter:
                    prev_sales_data = cls._filter_sales_by_channel(prev_sales_data, parsed_channels)
                curr_p_dicts = [p.model_dump() if hasattr(p, "model_dump") else p for p in response.top_products]
                prev_p_dicts = [p.model_dump() if hasattr(p, "model_dump") else p for p in (response.previous.top_products or [])]
                response.period_comparison = AnalyticsService.compare_periods(
                    session=session,
                    company_id=company_id,
                    current_sales=channel_filtered_sales if 'channel_filtered_sales' in locals() else [],
                    previous_sales=prev_sales_data,
                    current_top_products=curr_p_dicts,
                    previous_top_products=prev_p_dicts,
                    current_period_meta={"start_date": str(start_date), "end_date": str(end_date), "revenue": response.kpis.total_revenue, "orders": response.kpis.total_orders},
                    previous_period_meta={"start_date": str(prev_s), "end_date": str(prev_e), "revenue": response.previous.kpis.total_revenue, "orders": response.previous.kpis.total_orders},
                )

        if include_month:
            month_s, month_e = cls._resolve_current_month_range(end_date)
            response.current_month = cls._calculate_lightweight_period(
                session,
                company_id,
                month_s,
                month_e,
                product_search=product_search,
                channels=parsed_channels,
                include_products=include_products,
            )

        if include_goal:
            goal_rec = GoalsService.get_goal_by_period(session, end_date.year, end_date.month, company_id)
            if goal_rec:
                achieve_pct = (
                    round((response.kpis.total_revenue / goal_rec.target_revenue * 100), 2)
                    if goal_rec.target_revenue > 0
                    else None
                )
                response.goal = DashboardGoalComparison(
                    year=end_date.year,
                    month=end_date.month,
                    target_revenue=goal_rec.target_revenue,
                    target_orders=goal_rec.target_orders,
                    target_items=goal_rec.target_items,
                    status=goal_rec.status,
                    actual_revenue=round(response.kpis.total_revenue, 2),
                    achievement_percent=achieve_pct,
                    revenue_gap=round(response.kpis.total_revenue - goal_rec.target_revenue, 2),
                )

        # Cache decision: 24h for past closed periods, 300s for today/current
        ttl = 86400.0 if end_date < today else 300.0
        _dashboard_cache.set(cache_key, response, ttl=ttl)

        return response
