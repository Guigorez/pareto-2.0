import json
from collections import defaultdict
from datetime import date, timedelta
from typing import Any, Dict, List, Tuple, Optional

from sqlalchemy import text
from sqlmodel import Session, select

from app.modules.config.models import AppConfig
from app.modules.sales.models import Sale
from app.modules.sales.schemas import (
    ElasticityPoint,
    ElasticityResponse,
    ElasticitySummary,
    ProductPerformance,
    ProductTrendItem,
    ProductTrendPoint,
)


import time

class AnalyticsService:
    # Simples cache em memória (TTL: 5 min)
    _cache: Dict[str, Tuple[float, Any]] = {}
    CACHE_TTL = 300  # segundos

    @classmethod
    def _get_cached(cls, key: str) -> Optional[Any]:
        if key in cls._cache:
            timestamp, data = cls._cache[key]
            if time.time() - timestamp < cls.CACHE_TTL:
                return data
            else:
                del cls._cache[key]
    @classmethod
    def _set_cached(cls, key: str, data: Any):
        # Limita o cache a 100 itens para não vazar memória
        if len(cls._cache) >= 100:
            cls._cache.clear()
        cls._cache[key] = (time.time(), data)

    @staticmethod
    def _get_financial_configs(session: Session, company_id: int) -> Dict[str, float]:
        configs = session.execute(select(AppConfig).where(AppConfig.company_id == company_id)).scalars().all()

        result = {
            "tax_percent": 0.1085,
            "commission_percent": 0.175,
            "ads_percent": 0.0,
            "logistics_unit": 6.13,
            "freight_percent": 0.08,
        }
        for c in configs:
            try:
                result[c.key] = float(c.value)
            except:
                pass
        return result

    @staticmethod
    def _get_inventory_costs(session: Session, company_id: int) -> Dict[str, float]:

        """
        Recupera os custos reais dos produtos da tabela de inventário (source of truth).
        """
        from app.modules.inventory.models import Inventory
        # Get SKUs, material_ids and costs from the local inventory table
        items = session.execute(select(Inventory.material_id, Inventory.sku, Inventory.cost_price).where(Inventory.company_id == company_id)).all()

        # Map both ID and SKU to the cost for robust matching
        costs = {}
        for i in items:
            c = float(i.cost_price or 0)
            if i.material_id:
                costs[str(i.material_id)] = c
            if i.sku:
                costs[str(i.sku).strip()] = c
        return costs

    @staticmethod
    def get_sales_by_period(
        session: Session, start_date: date, end_date: date, company_id: int
    ) -> List[Sale]:

        """
        Recupera vendas do período do banco local (Sincronizado).
        """
        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date, Sale.issue_date <= end_date
        )

        return session.execute(query).scalars().all()

    @staticmethod
    def get_raw_sales_data(
        session: Session, start_date: date, end_date: date, company_id: int
    ) -> List[Tuple[Any, ...]]:

        """
        High-performance fetch for large datasets.
        Returns tuples (issue_date, items_json) instead of Pydantic models.
        Bypasses ORM overhead.
        """
        statement = text("SELECT issue_date, items FROM sales WHERE company_id = :company_id AND issue_date >= :start_date AND issue_date <= :end_date")
        result = session.execute(statement, {"company_id": company_id, "start_date": start_date, "end_date": end_date})
        return result.fetchall()


    @staticmethod
    def get_top_products_v2(
        session: Session, start_date: date, end_date: date, company_id: int, top_n: int = 10
    ) -> Tuple[List[ProductPerformance], float, float]:

        """
        Calcula os Top N produtos (Curva A/Pareto) baseando-se nos dados sincronizados (Sale.items).
        Agrega vendas por nome de produto e ordena por receita.
        Aplica deduções financeiras globais (impostos, taxas, marketing, fixos) para Margem Real.
        """
        cache_key = f"top_products_{company_id}_{start_date}_{end_date}_{top_n}"

        cached_data = AnalyticsService._get_cached(cache_key)
        if cached_data is not None:
            return cached_data

        configs = AnalyticsService._get_financial_configs(session, company_id)

        inv_costs = AnalyticsService._get_inventory_costs(session, company_id)


        # Fetch real ads spend: {(sku, channel) -> total_spent} for the period
        from app.modules.sales.ads_service import AdsService
        ads_lookup = AdsService.get_ads_lookup(session, start_date, end_date)
        
        # 1. Fetch Sales within period
        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date, Sale.issue_date <= end_date
        )
        sales = session.execute(query).scalars().all()


        # 2. Aggregate Data
        product_stats: Dict[str, Dict[str, Any]] = defaultdict(
            lambda: {"name": "", "revenue": 0.0, "cost": 0.0, "quantity": 0, "orders": set()}
        )

        for sale in sales:
            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            channel_name = raw_ch if raw_ch else "OUTROS"
            comm_rate = configs.get(f"marketplace_{channel_name}_commission", configs.get("commission_percent", 0.0))
            freight_rate = configs.get(f"marketplace_{channel_name}_freight", configs.get("freight_percent", 0.0))
            
            items = AnalyticsService._parse_sale_items(sale)

            for item in items:
                code = str(item.get("code") or "").strip()
                name = (item.get("name") or "Produto Desconhecido").strip()
                # Use code as primary key, fallback to name if code missing
                key = code if code else name

                total = float(item.get("total") or 0) or (float(item.get("price") or 0) * float(item.get("quantity") or 0))
                qty = float(item.get("quantity") or 0)
                
                # Priority: Inventory Table (local) > Items JSON/ERP Cost
                cost_price = inv_costs.get(code)
                if cost_price is None:
                    # Fallback to what was in the item JSON if SKU not found in inventory
                    cost_price = float(item.get("cost_price") or item.get("cost") or 0)
                
                total_cost = cost_price * qty

                item_deductions = (total * comm_rate) + \
                                  (total * freight_rate) + \
                                  (total * configs.get("tax_percent", 0.0)) + \
                                  (qty * configs.get("logistics_unit", 0.0))

                # Ads: track revenue per (sku, channel) to distribute later
                stats = product_stats[key]
                if not stats["name"]:
                    stats["name"] = name

                # Accumulate per-channel revenue for ads distribution
                ch_rev_key = f"_ch_{channel_name}"
                stats[ch_rev_key] = float(stats.get(ch_rev_key, 0.0)) + total
                
                stats["revenue"] = float(stats["revenue"]) + total
                stats["cost"] = float(stats["cost"]) + total_cost
                stats["deductions"] = float(stats.get("deductions", 0.0)) + item_deductions
                stats["quantity"] = int(stats["quantity"]) + int(qty)
                stats["orders"].add(sale.id)

        # 3. Convert to List and Sort
        results = []
        for key, stats in product_stats.items():
            name = stats["name"]
            revenue = float(stats["revenue"])
            cost = float(stats["cost"])
            qty = int(stats["quantity"])
            deductions = float(stats.get("deductions", 0.0))

            # Add real ads spend for this product across all channels
            ads_total = 0.0
            for ch_key, ch_spent in ads_lookup.items():
                if ch_key[0] == key:  # matching SKU
                    ads_total += ch_spent
            
            # Real Margin calculation: CMV + deductions + real ads spend
            real_profit = revenue - cost - deductions - ads_total
            margin_pct = (real_profit / revenue * 100) if revenue > 0 else 0.0
            
            results.append(
                {
                    "product_sku": key,
                    "product_name": name,
                    "orders_count": len(stats["orders"]),
                    "items_sold": qty,
                    "total_revenue": revenue,
                    "margin_percent": round(margin_pct, 1),
                }
            )

        # Sort by Revenue Descending
        results.sort(key=lambda x: x["total_revenue"], reverse=True)

        # 4. Global Totals (Calculated from items JSON)
        total_revenue_accum = sum(p["total_revenue"] for p in results)
        
        # Calculate total cost of all products (CMV + Deductions)
        # We need to sum up the cost of all products, not just top N
        total_cost_accum = 0.0
        for item_key, stats in product_stats.items():
            cost = float(stats["cost"])
            deductions = float(stats.get("deductions", 0.0))
            
            total_cost_accum += (cost + deductions)

        # 5. Return Top N and Totals
        final_result = [ProductPerformance(**{**p, "margin_percent": p.get("margin_percent", 0.0)}) for p in results[:top_n]]
        
        return_data = (final_result, float(total_revenue_accum), float(total_cost_accum))
        AnalyticsService._set_cached(cache_key, return_data)
        return return_data


    @staticmethod
    def get_product_channel_breakdown(
        session: Session, sku: str, start_date: date, end_date: date, company_id: int
    ) -> List[dict]:

        configs = AnalyticsService._get_financial_configs(session, company_id)

        inv_costs = AnalyticsService._get_inventory_costs(session, company_id)

        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date, Sale.issue_date <= end_date
        )

        sales = session.execute(query).scalars().all()

        channel_stats = defaultdict(
            lambda: {"revenue": 0.0, "cost": 0.0, "deductions": 0.0, "quantity": 0, "orders": set()}
        )

        for sale in sales:
            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            channel_name = raw_ch if raw_ch else "OUTROS"
            
            comm_rate = configs.get(f"marketplace_{channel_name}_commission", configs.get("commission_percent", 0.0))
            freight_rate = configs.get(f"marketplace_{channel_name}_freight", configs.get("freight_percent", 0.0))

            items = AnalyticsService._parse_sale_items(sale)
            for item in items:
                code = str(item.get("code") or "").strip()
                if code != sku:
                    continue

                total = float(item.get("total") or 0) or (float(item.get("price") or 0) * float(item.get("quantity") or 0))
                qty = float(item.get("quantity") or 0)
                
                cost_price = inv_costs.get(code)
                if cost_price is None:
                    cost_price = float(item.get("cost_price") or item.get("cost") or 0)
                
                total_cost = cost_price * qty
                
                item_deductions = (total * comm_rate) + \
                                  (total * freight_rate) + \
                                  (total * configs.get("tax_percent", 0.0)) + \
                                  (qty * configs.get("logistics_unit", 0.0)) + \
                                  (total * configs.get("ads_percent", 0.0))
                
                stats = channel_stats[channel_name]
                stats["revenue"] += total
                stats["cost"] += total_cost
                stats["deductions"] += item_deductions
                stats["quantity"] += int(qty)
                stats["orders"].add(sale.id)

        results = []
        for channel, stats in channel_stats.items():
            revenue = float(stats["revenue"])
            cost = float(stats["cost"])
            deductions = float(stats["deductions"])
            real_profit = revenue - cost - deductions
            margin_pct = (real_profit / revenue * 100) if revenue > 0 else 0.0
            
            results.append({
                "channel": channel,
                "orders_count": len(stats["orders"]),
                "items_sold": stats["quantity"],
                "total_revenue": revenue,
                "margin_percent": round(margin_pct, 1),
            })

        results.sort(key=lambda x: x["total_revenue"], reverse=True)
        return results

    @staticmethod
    def _parse_sale_items(sale: Sale) -> list:
        items = []
        try:
            if isinstance(sale.items, str):
                items = json.loads(sale.items)
            elif isinstance(sale.items, list):
                items = sale.items
        except Exception:
            return []
        return items or []

    @staticmethod
    def get_product_trends(
        session: Session, start_date: date, end_date: date, company_id: int, top_n: int = 8
    ) -> List[ProductTrendItem]:

        cache_key = f"product_trends_{company_id}_{start_date}_{end_date}_{top_n}"

        cached_data = AnalyticsService._get_cached(cache_key)
        if cached_data is not None:
            return cached_data

        window_days = (end_date - start_date).days + 1
        previous_end = start_date - timedelta(days=1)
        previous_start = previous_end - timedelta(days=window_days - 1)

        inv_costs = AnalyticsService._get_inventory_costs(session, company_id)

        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= previous_start, Sale.issue_date <= end_date
        )
        sales = session.execute(query).scalars().all()


        def aggregate(range_start: date, range_end: date) -> Tuple[dict, float, int]:
            stats: Dict[str, Dict[str, Any]] = defaultdict(
                lambda: {"revenue": 0.0, "cost": 0.0, "items": 0, "orders": set()}
            )
            total_revenue = 0.0
            total_items = 0
            for sale in sales:
                if not (range_start <= sale.issue_date <= range_end):
                    continue
                items = AnalyticsService._parse_sale_items(sale)
                for item in items:
                    name = item.get("name") or "Produto Desconhecido"
                    total = float(item.get("total") or 0) or (float(item.get("price") or 0) * float(item.get("quantity") or 0))
                    qty = float(item.get("quantity") or 0)
                    
                    code = str(item.get("code") or "").strip()
                    cost_price = inv_costs.get(code)
                    if cost_price is None:
                        cost_price = float(item.get("cost_price") or item.get("cost") or 0)
                        
                    total_cost = cost_price * qty
                    
                    stats_entry = stats[name]
                    stats_entry["revenue"] = float(stats_entry["revenue"]) + total
                    stats_entry["cost"] = float(stats_entry["cost"]) + total_cost
                    stats_entry["items"] = int(stats_entry["items"]) + int(qty)
                    stats_entry["orders"].add(sale.id)
                    total_revenue += total
                    total_items += int(qty)
            return stats, total_revenue, total_items

        current_stats, current_total_revenue, _ = aggregate(start_date, end_date)
        previous_stats, previous_total_revenue, _ = aggregate(previous_start, previous_end)
        
        configs = AnalyticsService._get_financial_configs(session, company_id)


        ranked = sorted(
            current_stats.items(), key=lambda item: item[1]["revenue"], reverse=True
        )
        top_products = [name for name, _ in ranked[:top_n]]

        # Build daily series for current window
        date_series = [start_date + timedelta(days=offset) for offset in range((end_date - start_date).days + 1)]
        daily_stats = defaultdict(lambda: defaultdict(lambda: {"revenue": 0.0, "items": 0}))
        for sale in sales:
            if not (start_date <= sale.issue_date <= end_date):
                continue
            items = AnalyticsService._parse_sale_items(sale)
            for item in items:
                name = item.get("name") or "Produto Desconhecido"
                total = float(item.get("total") or 0)
                qty = float(item.get("quantity") or 0)
                day_entry = daily_stats[name][sale.issue_date]
                day_entry["revenue"] += total
                day_entry["items"] += int(qty)

        results = []
        for name in top_products:
            current = current_stats.get(name, {"revenue": 0.0, "cost": 0.0, "items": 0})
            previous = previous_stats.get(name, {"revenue": 0.0, "items": 0})

            current_rev = float(current.get("revenue", 0.0))
            current_cost = float(current.get("cost", 0.0))
            previous_rev = float(previous.get("revenue", 0.0))
            current_share = (current_rev / current_total_revenue * 100) if current_total_revenue > 0 else 0.0
            previous_share = (previous_rev / previous_total_revenue * 100) if previous_total_revenue > 0 else 0.0

            revenue_delta = 0.0
            if previous_rev > 0:
                revenue_delta = ((current_rev - previous_rev) / previous_rev) * 100

            # Real Margin calculation
            qty = int(current.get("items", 0))
            deductions = (current_rev * configs["commission_percent"]) + \
                         (current_rev * configs["freight_percent"]) + \
                         (current_rev * configs["tax_percent"]) + \
                         (qty * configs["logistics_unit"]) + \
                         (current_rev * configs["ads_percent"])
            
            real_profit = current_rev - current_cost - deductions
            margin_pct = (real_profit / current_rev * 100) if current_rev > 0 else 0.0

            series = []
            for day in date_series:
                day_data = daily_stats[name].get(day, {"revenue": 0.0, "items": 0})
                series.append(
                    ProductTrendPoint(
                        date=day,
                        revenue=round(float(day_data.get("revenue", 0.0)), 2),
                        items=int(day_data.get("items", 0)),
                    )
                )

            results.append(
                ProductTrendItem(
                    product_name=name,
                    current_revenue=round(current_rev, 2),
                    previous_revenue=round(previous_rev, 2),
                    revenue_delta_percent=round(revenue_delta, 1),
                    current_share_percent=round(current_share, 1),
                    previous_share_percent=round(previous_share, 1),
                    share_delta_percent=round(current_share - previous_share, 1),
                    current_items=int(current.get("items", 0)),
                    previous_items=int(previous.get("items", 0)),
                    margin_percent=round(margin_pct, 1),
                    series=series,
                )
            )

        AnalyticsService._set_cached(cache_key, results)
        return results

    @staticmethod
    def get_price_elasticity_proxy(
        session: Session, end_date: date, company_id: int, weeks: int = 8
    ) -> ElasticityResponse:

        start_date = end_date - timedelta(weeks=weeks - 1, days=end_date.weekday())

        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date, Sale.issue_date <= end_date
        )
        sales = session.exec(query).all()


        weekly = defaultdict(lambda: {"revenue": 0.0, "orders": 0, "items": 0})
        for sale in sales:
            week_start = sale.issue_date - timedelta(days=sale.issue_date.weekday())
            weekly[week_start]["revenue"] += sale.total_value
            weekly[week_start]["orders"] += 1
            weekly[week_start]["items"] += int(sale.items_count or 0)

        series = []
        current = start_date
        while current <= end_date:
            data = weekly.get(current, {"revenue": 0.0, "orders": 0, "items": 0})
            avg_ticket = data["revenue"] / data["orders"] if data["orders"] else 0.0
            series.append(
                ElasticityPoint(
                    week_start=current,
                    revenue=round(data["revenue"], 2),
                    orders=int(data["orders"]),
                    items=int(data["items"]),
                    avg_ticket=round(avg_ticket, 2),
                )
            )
            current += timedelta(days=7)

        def pct_change(current_val: float, previous_val: float) -> float:
            if previous_val == 0:
                return 0.0
            return ((current_val - previous_val) / previous_val) * 100

        ticket_change = 0.0
        volume_change = 0.0
        if len(series) >= 2:
            ticket_change = pct_change(series[-1].avg_ticket, series[-2].avg_ticket)
            volume_change = pct_change(series[-1].items, series[-2].items)

        def correlation(values_x: List[float], values_y: List[float]) -> float:
            if len(values_x) < 2:
                return 0.0
            mean_x = sum(values_x) / len(values_x)
            mean_y = sum(values_y) / len(values_y)
            num = sum((x - mean_x) * (y - mean_y) for x, y in zip(values_x, values_y))
            den_x = sum((x - mean_x) ** 2 for x in values_x)
            den_y = sum((y - mean_y) ** 2 for y in values_y)
            if den_x == 0 or den_y == 0:
                return 0.0
            return num / (den_x ** 0.5 * den_y ** 0.5)

        ticket_series = [p.avg_ticket for p in series if p.avg_ticket > 0]
        volume_series = [p.items for p in series if p.avg_ticket > 0]
        corr = correlation(ticket_series, volume_series)

        if corr <= -0.3:
            interpretation = "Sensivel a preco"
        elif corr >= 0.3:
            interpretation = "Demanda premium"
        else:
            interpretation = "Neutro"

        return ElasticityResponse(
            series=series,
            summary=ElasticitySummary(
                ticket_change_percent=round(ticket_change, 1),
                volume_change_percent=round(volume_change, 1),
                correlation=round(corr, 2),
                interpretation=interpretation,
            ),
        )
