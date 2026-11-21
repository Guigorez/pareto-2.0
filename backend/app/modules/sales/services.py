from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional

from app.modules.sales.schemas import (
    ChannelPerformance,
    DailyMetricPoint,
    DashboardKPIs,
    DashboardResponse,
    KPISeries,
    ProductPerformance,
)


class SalesAnalyticsService:
    @staticmethod
    def calculate_sale_costs(
        sales_data: list,
        inventory_costs: Optional[Dict[str, float]] = None,
        sale_items_map: Optional[Dict[int, List[Any]]] = None,
    ) -> Dict[int, float]:
        """Calculate each sale cost once so all dashboard aggregations can reuse it."""
        from app.modules.sales.analytics_service import AnalyticsService

        computed_costs: Dict[int, float] = {}
        for sale in sales_data:
            sale_cost = getattr(sale, "total_cost", 0.0) or 0.0
            if sale_cost <= 0:
                items = (
                    AnalyticsService._resolve_sale_items(sale, sale_items_map)
                    if sale_items_map is not None
                    else AnalyticsService._parse_sale_items(sale)
                )
                for item in items:
                    code = str(item.get("code") or "").strip()
                    if inventory_costs and code in inventory_costs:
                        unit_cost = float(inventory_costs[code] or 0.0)
                    else:
                        unit_cost = float(item.get("cost") or item.get("cost_price") or 0.0)
                    quantity = float(item.get("quantity") or 0)
                    sale_cost += unit_cost * quantity
            computed_costs[id(sale)] = sale_cost

        return computed_costs

    @staticmethod
    def build_kpi_series(
        sales_data: list,
        start_date: date,
        end_date: date,
        inventory_costs: Optional[Dict[str, float]] = None,
        sale_costs: Optional[Dict[int, float]] = None,
        sale_items_map: Optional[Dict[int, List[Any]]] = None,
    ) -> KPISeries:
        daily_totals = {}
        daily_costs = {}
        daily_orders = {}
        if sale_costs is None:
            sale_costs = SalesAnalyticsService.calculate_sale_costs(
                sales_data, inventory_costs, sale_items_map=sale_items_map
            )

        for sale in sales_data:
            raw_date = getattr(sale, "date", None) or getattr(sale, "issue_date", None)
            sale_date = raw_date.date() if hasattr(raw_date, "date") else raw_date
            if sale_date not in daily_totals:
                daily_totals[sale_date] = 0.0
                daily_costs[sale_date] = 0.0
                daily_orders[sale_date] = 0
            
            sale_total_cost = sale_costs.get(id(sale), 0.0)

            daily_totals[sale_date] += sale.total_value
            daily_costs[sale_date] += sale_total_cost
            daily_orders[sale_date] += 1

        total_revenue_series = []
        total_orders_series = []
        average_ticket_series = []
        average_cost_series = []

        current = start_date
        while current <= end_date:
            revenue = float(daily_totals.get(current, 0.0))
            cost = float(daily_costs.get(current, 0.0))
            orders = int(daily_orders.get(current, 0))
            avg_ticket = revenue / orders if orders > 0 else 0.0
            avg_cost = cost / orders if orders > 0 else 0.0

            current_datetime = datetime.combine(current, datetime.min.time())
            total_revenue_series.append(DailyMetricPoint(date=current_datetime, value=round(revenue, 2)))
            total_orders_series.append(DailyMetricPoint(date=current_datetime, value=orders))
            average_ticket_series.append(DailyMetricPoint(date=current_datetime, value=round(avg_ticket, 2)))
            average_cost_series.append(DailyMetricPoint(date=current_datetime, value=round(avg_cost, 2)))

            current += timedelta(days=1)

        return KPISeries(
            total_revenue=total_revenue_series,
            total_orders=total_orders_series,
            average_ticket=average_ticket_series,
            average_cost=average_cost_series,
        )

    @staticmethod
    def calculate_channel_performance(
        sales_data: list,
        total_revenue: Optional[float] = None,
        computed_costs: Optional[Dict[int, float]] = None,
        channel_totals_override: Optional[Dict[str, dict]] = None,
    ) -> List[ChannelPerformance]:
        if not sales_data:
            return []

        channels_map = {}
        for sale in sales_data:
            c_name = sale.channel.replace(" ANIMO SHOP", "").strip()
            if c_name not in channels_map:
                channels_map[c_name] = {
                    "revenue": 0.0,
                    "volume": 0,
                    "ads_spend": 0.0,
                    "ads_revenue": 0.0,
                    "cost": 0.0,
                }
            channels_map[c_name]["revenue"] += sale.total_value
            channels_map[c_name]["volume"] += getattr(sale, "items_count", 1)
            if computed_costs:
                channels_map[c_name]["cost"] += computed_costs.get(id(sale), 0.0)

            ads_cost = getattr(sale, "real_ads_cost", 0.0) or 0.0
            if ads_cost > 0:
                channels_map[c_name]["ads_spend"] += ads_cost
                channels_map[c_name]["ads_revenue"] += sale.total_value

        sorted_channels = sorted(channels_map.items(), key=lambda x: x[1]["revenue"], reverse=True)
        tot_rev = total_revenue if total_revenue is not None else sum(s.total_value for s in sales_data)

        channel_performance = []
        for c_name, data in sorted_channels:
            c_revenue = data["revenue"]
            c_volume = data["volume"]
            c_ads_spend = data["ads_spend"]
            c_ads_revenue = data["ads_revenue"]
            c_cost = data["cost"]

            if channel_totals_override and c_name in channel_totals_override:
                ct = channel_totals_override[c_name]
                c_cost = ct["cost"]
                c_deductions = ct["deductions"]
                c_tax_credit = ct["tax_credit"]
                c_ads_total = ct["ads_total"]
                c_margin = c_revenue - c_cost - c_deductions - c_ads_total + c_tax_credit
            else:
                c_margin = c_revenue - c_cost

            c_margin_percent = (c_margin / c_revenue) * 100 if c_revenue > 0 else 0.0
            share = (c_revenue / tot_rev) * 100 if tot_rev > 0 else 0.0

            c_acos = (c_ads_spend / c_ads_revenue) * 100 if c_ads_revenue > 0 else 0.0
            c_tacos = (c_ads_spend / c_revenue) * 100 if c_revenue > 0 else 0.0

            channel_performance.append(
                ChannelPerformance(
                    channel_name=c_name,
                    revenue=round(c_revenue, 2),
                    volume=c_volume,
                    share_percent=round(share, 2),
                    acos=round(c_acos, 2),
                    tacos=round(c_tacos, 2),
                    margin_percent=round(c_margin_percent, 2),
                    margin_amount=round(c_margin, 2),
                )
            )

        return channel_performance

    @staticmethod
    def get_dashboard_metrics(
        sales_data: list,
        top_products_data: Optional[list] = None,
        kpi_series: Optional[KPISeries] = None,
        total_revenue_override: Optional[float] = None,
        total_cost_override: Optional[float] = None,
        inventory_costs: Optional[Dict[str, float]] = None,
        channel_totals_override: Optional[Dict[str, dict]] = None,
        sale_costs: Optional[Dict[int, float]] = None,
    ) -> DashboardResponse:
        """
        Recebe lista de vendas (para KPIs e Gráficos) e lista de Top Produtos (já agregada).
        """
        # 1. Verificar se há dados
        if not sales_data and not top_products_data:
            empty_series = KPISeries(
                total_revenue=[],
                total_orders=[],
                average_ticket=[],
                average_cost=[],
            )
            return DashboardResponse(
                kpis=DashboardKPIs(
                    total_revenue=0.0,
                    total_orders=0,
                    total_items=0,
                    average_ticket=0.0,
                    average_cost=0.0,
                    gross_margin_percent=0.0,
                    consolidated_revenue=0.0,
                    coverage_pct=0.0,
                    items_revenue=0.0,
                    freight_revenue=0.0,
                    cmv_cost=0.0,
                    operational_deductions=0.0,
                    costs_available=True,
                    cmv_available=True,
                    ads_available=True,
                ),
                top_products=[],
                channel_performance=[],
                kpi_series=kpi_series or empty_series,
                city_performance=[],
                state_performance=[],
            )

        # 2. Calcular KPIs Gerais
        total_revenue = total_revenue_override if total_revenue_override is not None else sum(sale.total_value for sale in sales_data)
        
        computed_costs = (
            sale_costs
            if sale_costs is not None
            else SalesAnalyticsService.calculate_sale_costs(sales_data, inventory_costs)
        )

        if total_cost_override is not None:
            total_cost = total_cost_override
        else:
            total_cost = sum(computed_costs[id(sale)] for sale in sales_data)

        total_orders = len(sales_data)
        total_items = sum(getattr(sale, "items_count", 0) for sale in sales_data)
        average_ticket = total_revenue / total_orders if total_orders > 0 else 0
        average_cost = total_cost / total_orders if total_orders > 0 else 0

        gross_profit = total_revenue - total_cost
        total_difal = sum(float(getattr(sale, "difal_amount", 0.0) or 0.0) for sale in sales_data)
        net_profit = gross_profit

        if total_revenue > 0:
            gross_margin = (gross_profit / total_revenue) * 100
            net_margin = gross_margin
        else:
            gross_margin = 0.0
            net_margin = 0.0

        consolidated_revenue = sum(sale.total_value for sale in sales_data if getattr(sale, "consolidated_at", None) is not None)
        coverage_pct = (consolidated_revenue / total_revenue * 100) if total_revenue > 0 else 0.0

        freight_revenue = sum(float(getattr(sale, "freight_value", 0.0) or 0.0) for sale in sales_data)
        if total_revenue_override is not None:
            items_revenue = total_revenue
            freight_revenue = 0.0
        else:
            items_revenue = max(0.0, total_revenue - freight_revenue) if freight_revenue <= total_revenue else total_revenue

        cmv_raw = sum(computed_costs[id(sale)] for sale in sales_data)
        cmv_available = (cmv_raw > 0) or (len(sales_data) == 0)
        costs_available = cmv_available
        operational_deductions = max(0.0, total_cost - cmv_raw) if total_cost > cmv_raw else 0.0

        kpis = DashboardKPIs(
            total_revenue=round(total_revenue, 2),
            total_orders=total_orders,
            total_items=total_items,
            average_ticket=round(average_ticket, 2),
            average_cost=round(average_cost, 2),
            gross_margin_percent=round(gross_margin, 2),
            total_difal=round(total_difal, 2),
            net_profit=round(net_profit, 2),
            net_margin_percent=round(net_margin, 2),
            consolidated_revenue=round(consolidated_revenue, 2),
            coverage_pct=round(coverage_pct, 2),
            items_revenue=round(items_revenue, 2),
            freight_revenue=round(freight_revenue, 2),
            cmv_cost=round(cmv_raw, 2),
            operational_deductions=round(operational_deductions, 2),
            costs_available=costs_available,
            cmv_available=cmv_available,
            ads_available=True,
        )

        # 3. Top Produtos
        top_products = []
        if top_products_data:
            for p in top_products_data:
                top_products.append(
                    ProductPerformance(
                        product_sku=p.get("product_sku"),
                        product_name=p["product_name"],
                        orders_count=p["orders_count"],
                        items_sold=p["items_sold"],
                        total_revenue=p["total_revenue"],
                        margin_percent=p["margin_percent"],
                        acos=p.get("acos", 0.0),
                        tacos=p.get("tacos", 0.0),
                        image_url=p.get("image_url"),
                    )
                )

        # 4. Performance por Canal
        channel_performance = SalesAnalyticsService.calculate_channel_performance(
            sales_data=sales_data,
            total_revenue=total_revenue,
            computed_costs=computed_costs,
            channel_totals_override=channel_totals_override,
        )

        # 5. Performance por Estado e Cidade (base integral, sem truncamento na agregação)
        states_map: Dict[str, Dict[str, Any]] = {}
        cities_map: Dict[str, Dict[str, Any]] = {}
        for sale in sales_data:
            uf_val = (sale.uf or "").strip().upper()
            if not uf_val:
                uf_val = "NÃO INFORMADO"
            if uf_val not in states_map:
                states_map[uf_val] = {"revenue": 0.0, "orders": 0}
            states_map[uf_val]["revenue"] += sale.total_value
            states_map[uf_val]["orders"] += 1

            city_val = sale.city.strip() if sale.city else ""
            if city_val and uf_val != "NÃO INFORMADO":
                city_label = f"{city_val}, {uf_val}"
            elif city_val:
                city_label = city_val
            elif uf_val != "NÃO INFORMADO":
                city_label = uf_val
            else:
                city_label = "Não Informado"
                
            if city_label not in cities_map:
                cities_map[city_label] = {"revenue": 0.0, "orders": 0, "uf": uf_val if uf_val != "NÃO INFORMADO" else None}
            cities_map[city_label]["revenue"] += sale.total_value
            cities_map[city_label]["orders"] += 1
            
        sorted_states = sorted(states_map.items(), key=lambda x: x[1]["revenue"], reverse=True)
        sorted_cities = sorted(cities_map.items(), key=lambda x: x[1]["revenue"], reverse=True)
        from app.modules.sales.schemas import CityPerformance, StatePerformance

        state_performance = [
            StatePerformance(
                uf=st_uf,
                total_revenue=round(st_data["revenue"], 2),
                orders_count=st_data["orders"],
                share_percent=round((st_data["revenue"] / total_revenue * 100), 2) if total_revenue > 0 else 0.0,
            )
            for st_uf, st_data in sorted_states
        ]

        city_performance = [
            CityPerformance(
                city_name=c_label,
                uf=c_data.get("uf"),
                revenue=round(c_data["revenue"], 2),
                orders_count=c_data["orders"]
            )
            for c_label, c_data in sorted_cities[:10]
        ]

        return DashboardResponse(
            kpis=kpis,
            top_products=top_products,
            channel_performance=channel_performance,
            kpi_series=kpi_series or KPISeries(
                total_revenue=[],
                total_orders=[],
                average_ticket=[],
                average_cost=[],
            ),
            city_performance=city_performance,
            state_performance=state_performance,
        )
