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

from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple, Union

from sqlalchemy import select
from sqlmodel import Session
import structlog

from app.core.cache import TTLCache
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.models import DailySummary, Sale
from app.modules.sales.schemas import (
    ChannelPerformance,
    CityPerformance,
    DailyMetricPoint,
    DashboardComparison,
    DashboardKPIs,
    DashboardResponse,
    KPISeries,
    ProductPerformance,
)
from app.modules.sales.services import SalesAnalyticsService

logger = structlog.get_logger("sales.dashboard_service")

# Global dashboard cache: 500 entries, 5 min default TTL
_dashboard_cache: TTLCache[str, DashboardResponse] = TTLCache(maxsize=500, default_ttl=300.0)


def get_dashboard_cache() -> TTLCache[str, DashboardResponse]:
    return _dashboard_cache


class DashboardService:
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
    ) -> str:
        return (
            f"dash:{company_id}:{start_date}:{end_date}:"
            f"p={include_products}:prev={include_previous}:m={include_month}:"
            f"ps={previous_start}:pe={previous_end}"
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
        net_profit = gross_profit - total_difal

        avg_ticket = total_rev / total_orders if total_orders > 0 else 0.0
        avg_cost = total_cmv / total_orders if total_orders > 0 else 0.0
        gross_margin = (gross_profit / total_rev * 100.0) if total_rev > 0 else 0.0
        net_margin = (net_profit / total_rev * 100.0) if total_rev > 0 else 0.0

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
    def _calculate_lightweight_period(
        cls,
        session: Session,
        company_id: int,
        start_date: date,
        end_date: date,
    ) -> DashboardComparison:
        """
        Calculates KPIs, series, and channel breakdown for a comparative period.
        Tries DailySummary first; falls back to Sale table if needed.
        """
        summary_result = cls._calculate_from_daily_summary(
            session, company_id, start_date, end_date
        )
        if summary_result is not None:
            kpis, kpi_series, channel_performance = summary_result
            return DashboardComparison(
                kpis=kpis,
                kpi_series=kpi_series,
                channel_performance=channel_performance,
            )

        # Fallback to Sale table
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
        inv_costs, _ = inventory_indexes
        current_sale_costs = SalesAnalyticsService.calculate_sale_costs(sales_data, inv_costs)
        series_sale_costs = (
            current_sale_costs
            if series_sales_data is sales_data
            else SalesAnalyticsService.calculate_sale_costs(series_sales_data, inv_costs)
        )

        kpi_series = SalesAnalyticsService.build_kpi_series(
            series_sales_data,
            series_start,
            end_date,
            inventory_costs=inv_costs,
            sale_costs=series_sale_costs,
        )

        metrics = SalesAnalyticsService.get_dashboard_metrics(
            sales_data,
            top_products_data=[],
            kpi_series=kpi_series,
            inventory_costs=inv_costs,
            sale_costs=current_sale_costs,
        )

        return DashboardComparison(
            kpis=metrics.kpis,
            kpi_series=metrics.kpi_series,
            channel_performance=metrics.channel_performance,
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
    ) -> DashboardResponse:
        """
        Main entry point for Sales Dashboard calculation.
        """
        today = date.today()
        if not end_date:
            end_date = today
        if not start_date:
            start_date = end_date

        cache_key = cls._build_cache_key(
            company_id,
            start_date,
            end_date,
            include_products,
            include_previous,
            include_month,
            previous_start,
            previous_end,
        )

        cached_response = _dashboard_cache.get(cache_key)
        if cached_response is not None:
            # Return deep-copied response with cached flag set to True
            return cached_response.model_copy(update={"cached": True}, deep=True)

        # Pre-load financial configs for ads_percent
        configs = AnalyticsService._get_financial_configs(session, company_id)
        applied_ads_percent = float(configs.get("ads_percent", 0.0) or 0.0)

        # 1. Primary Period Calculation
        if not include_products:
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
                applied_ads_percent=applied_ads_percent,
                cached=False,
            )
        else:
            # Full products path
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
            inv_costs, _ = inventory_indexes
            current_sale_costs = SalesAnalyticsService.calculate_sale_costs(sales_data, inv_costs)
            series_sale_costs = (
                current_sale_costs
                if series_sales_data is sales_data
                else SalesAnalyticsService.calculate_sale_costs(series_sales_data, inv_costs)
            )

            kpi_series = SalesAnalyticsService.build_kpi_series(
                series_sales_data,
                series_start,
                end_date,
                inventory_costs=inv_costs,
                sale_costs=series_sale_costs,
            )

            top_products_data, total_rev_items, total_cost_items, channel_totals = (
                AnalyticsService.get_top_products_v2(
                    session=session,
                    start_date=start_date,
                    end_date=end_date,
                    company_id=company_id,
                    top_n=1000,
                    exclude_air_fryer=False,
                    sales_data=sales_data,
                    inventory_indexes=inventory_indexes,
                )
            )
            top_products_dicts = [
                p.model_dump() if hasattr(p, "model_dump") else p for p in top_products_data
            ]

            metrics = SalesAnalyticsService.get_dashboard_metrics(
                sales_data,
                top_products_dicts,
                kpi_series,
                total_revenue_override=total_rev_items,
                total_cost_override=total_cost_items,
                inventory_costs=inv_costs,
                channel_totals_override=channel_totals,
                sale_costs=current_sale_costs,
            )

            response = DashboardResponse(
                kpis=metrics.kpis,
                top_products=metrics.top_products,
                channel_performance=metrics.channel_performance,
                kpi_series=metrics.kpi_series,
                city_performance=metrics.city_performance,
                applied_ads_percent=applied_ads_percent,
                cached=False,
            )

        # 2. Comparative Periods (if requested)
        if include_previous:
            prev_s, prev_e = cls._resolve_previous_range(
                start_date, end_date, previous_start, previous_end
            )
            response.previous = cls._calculate_lightweight_period(
                session, company_id, prev_s, prev_e
            )

        if include_month:
            month_s, month_e = cls._resolve_current_month_range(end_date)
            response.current_month = cls._calculate_lightweight_period(
                session, company_id, month_s, month_e
            )

        # Cache decision: 24h for past closed periods, 300s for today/current
        ttl = 86400.0 if end_date < today else 300.0
        _dashboard_cache.set(cache_key, response, ttl=ttl)

        return response
