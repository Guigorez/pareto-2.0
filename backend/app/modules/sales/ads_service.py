from datetime import date, datetime, timedelta
from typing import Dict, List, Optional, Tuple
from collections import defaultdict

from sqlmodel import Session, select, and_

from app.modules.sales.models import AdSpend, Sale
from app.modules.sales.schemas import (
    AdSpendCreate,
    AdSpendResponse,
    AdsDashboardKPIs,
    AdSpendByProduct,
    AdSpendWeeklyCreate,
    AdSpendWeeklyGrid,
    AdSpendDailyGrid,
)
from app.modules.sales.analytics_service import AnalyticsService


class AdsService:

    @staticmethod
    def upsert_batch(session: Session, entries: List[AdSpendCreate]) -> List[AdSpendResponse]:
        results = []
        for entry in entries:
            existing = session.execute(
                select(AdSpend).where(
                    and_(
                        AdSpend.product_sku == entry.product_sku,
                        AdSpend.channel == entry.channel.upper(),
                        AdSpend.spend_date == entry.spend_date,
                    )
                )
            ).scalar_one_or_none()

            if existing:
                existing.budget = entry.budget
                existing.spent = entry.spent
                existing.updated_at = datetime.utcnow()
                session.add(existing)
                results.append(existing)
            else:
                new_record = AdSpend(
                    product_sku=entry.product_sku,
                    channel=entry.channel.upper(),
                    spend_date=entry.spend_date,
                    budget=entry.budget,
                    spent=entry.spent,
                )
                session.add(new_record)
                session.flush()
                results.append(new_record)

        session.commit()
        return [AdSpendResponse.model_validate(r) for r in results]

    @staticmethod
    def get_spend_list(
        session: Session,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        product_sku: Optional[str] = None,
        channel: Optional[str] = None,
    ) -> List[AdSpendResponse]:
        query = select(AdSpend)
        if start_date:
            query = query.where(AdSpend.spend_date >= start_date)
        if end_date:
            query = query.where(AdSpend.spend_date <= end_date)
        if product_sku:
            query = query.where(AdSpend.product_sku == product_sku)
        if channel:
            query = query.where(AdSpend.channel == channel.upper())

        query = query.order_by(AdSpend.spend_date.desc(), AdSpend.product_sku)
        records = session.execute(query).scalars().all()
        return [AdSpendResponse.model_validate(r) for r in records]

    @staticmethod
    def delete_spend(session: Session, spend_id: int) -> bool:
        record = session.get(AdSpend, spend_id)
        if not record:
            return False
        session.delete(record)
        session.commit()
        return True

    @staticmethod
    def get_ads_lookup(
        session: Session, start_date: date, end_date: date
    ) -> Dict[Tuple[str, str], float]:
        """
        Returns a dict of (product_sku, channel) -> total_spent for the period.
        Used by analytics_service to replace global ads_percent.
        """
        query = select(AdSpend).where(
            AdSpend.spend_date >= start_date,
            AdSpend.spend_date <= end_date,
        )
        records = session.execute(query).scalars().all()

        lookup: Dict[Tuple[str, str], float] = defaultdict(float)
        for r in records:
            lookup[(r.product_sku, r.channel.upper())] += r.spent
        return dict(lookup)

    @staticmethod
    def get_dashboard(
        session: Session, start_date: date, end_date: date
    ) -> AdsDashboardKPIs:
        # 1. Get all ad spend in period
        spend_query = select(AdSpend).where(
            AdSpend.spend_date >= start_date,
            AdSpend.spend_date <= end_date,
        )
        spend_records = session.execute(spend_query).scalars().all()

        total_budget = sum(r.budget for r in spend_records)
        total_spent = sum(r.spent for r in spend_records)

        # 2. Get sales data for revenue
        configs = AnalyticsService._get_financial_configs(session)
        inv_costs = AnalyticsService._get_inventory_costs(session)

        sales_query = select(Sale).where(
            Sale.issue_date >= start_date,
            Sale.issue_date <= end_date,
        )
        sales = session.execute(sales_query).scalars().all()

        # Aggregate: total revenue, total cost, total orders
        total_revenue = 0.0
        total_cost_no_ads = 0.0
        total_orders = set()
        # Track which SKUs have ads
        skus_with_ads = {r.product_sku for r in spend_records}

        for sale in sales:
            total_orders.add(sale.id)
            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            channel_name = raw_ch if raw_ch else "OUTROS"
            comm_rate = configs.get(f"marketplace_{channel_name}_commission", configs.get("commission_percent", 0.0))
            freight_rate = configs.get(f"marketplace_{channel_name}_freight", configs.get("freight_percent", 0.0))

            items = AnalyticsService._parse_sale_items(sale)
            for item in items:
                total_val = float(item.get("total") or 0) or (float(item.get("price") or 0) * float(item.get("quantity") or 0))
                qty = float(item.get("quantity") or 0)
                code = str(item.get("code") or "").strip()

                cost_price = inv_costs.get(code, float(item.get("cost_price") or item.get("cost") or 0))
                item_cost = cost_price * qty

                deductions_no_ads = (total_val * comm_rate) + \
                                    (total_val * freight_rate) + \
                                    (total_val * configs.get("tax_percent", 0.0)) + \
                                    (qty * configs.get("logistics_unit", 0.0))

                total_revenue += total_val
                total_cost_no_ads += item_cost + deductions_no_ads

        orders_count = len(total_orders)
        budget_utilization = (total_spent / total_budget * 100) if total_budget > 0 else 0
        roas = (total_revenue / total_spent) if total_spent > 0 else 0
        tacos = (total_spent / total_revenue * 100) if total_revenue > 0 else 0
        acos = tacos  # Simplified: same as TACoS when we don't separate organic/paid
        cpa = (total_spent / orders_count) if orders_count > 0 else 0
        margin_without_ads = ((total_revenue - total_cost_no_ads) / total_revenue * 100) if total_revenue > 0 else 0
        margin_with_ads = ((total_revenue - total_cost_no_ads - total_spent) / total_revenue * 100) if total_revenue > 0 else 0

        return AdsDashboardKPIs(
            total_budget=round(total_budget, 2),
            total_spent=round(total_spent, 2),
            budget_utilization=round(budget_utilization, 1),
            roas=round(roas, 2),
            tacos=round(tacos, 1),
            acos=round(acos, 1),
            cpa=round(cpa, 2),
            margin_with_ads=round(margin_with_ads, 1),
            margin_without_ads=round(margin_without_ads, 1),
        )

    @staticmethod
    def get_by_product(
        session: Session, start_date: date, end_date: date
    ) -> List[AdSpendByProduct]:
        # 1. Get ads spend aggregated by sku+channel
        spend_query = select(AdSpend).where(
            AdSpend.spend_date >= start_date,
            AdSpend.spend_date <= end_date,
        )
        spend_records = session.execute(spend_query).scalars().all()

        spend_agg: Dict[Tuple[str, str], Dict] = defaultdict(lambda: {"budget": 0.0, "spent": 0.0})
        for r in spend_records:
            key = (r.product_sku, r.channel.upper())
            spend_agg[key]["budget"] += r.budget
            spend_agg[key]["spent"] += r.spent

        # 2. Get sales data
        configs = AnalyticsService._get_financial_configs(session)
        inv_costs = AnalyticsService._get_inventory_costs(session)

        sales_query = select(Sale).where(
            Sale.issue_date >= start_date,
            Sale.issue_date <= end_date,
        )
        sales = session.execute(sales_query).scalars().all()

        # Aggregate revenue by sku+channel
        product_data: Dict[Tuple[str, str], Dict] = defaultdict(
            lambda: {"name": "", "revenue": 0.0, "cost": 0.0, "orders": set()}
        )

        for sale in sales:
            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            channel_name = raw_ch if raw_ch else "OUTROS"
            comm_rate = configs.get(f"marketplace_{channel_name}_commission", configs.get("commission_percent", 0.0))
            freight_rate = configs.get(f"marketplace_{channel_name}_freight", configs.get("freight_percent", 0.0))

            items = AnalyticsService._parse_sale_items(sale)
            for item in items:
                code = str(item.get("code") or "").strip()
                name = (item.get("name") or "").strip()
                total_val = float(item.get("total") or 0) or (float(item.get("price") or 0) * float(item.get("quantity") or 0))
                qty = float(item.get("quantity") or 0)

                cost_price = inv_costs.get(code, float(item.get("cost_price") or item.get("cost") or 0))
                deductions = (total_val * comm_rate) + (total_val * freight_rate) + \
                             (total_val * configs.get("tax_percent", 0.0)) + \
                             (qty * configs.get("logistics_unit", 0.0))

                key = (code, channel_name)
                pd = product_data[key]
                if not pd["name"]:
                    pd["name"] = name
                pd["revenue"] += total_val
                pd["cost"] += (cost_price * qty) + deductions
                pd["orders"].add(sale.id)

        # 3. Build results: only products that have ad spend
        results = []
        for (sku, channel), spend_info in spend_agg.items():
            pd = product_data.get((sku, channel), {"name": sku, "revenue": 0, "cost": 0, "orders": set()})
            revenue = pd["revenue"]
            cost = pd["cost"]
            spent = spend_info["spent"]
            orders = len(pd["orders"])

            roas = (revenue / spent) if spent > 0 else 0
            acos = (spent / revenue * 100) if revenue > 0 else 0
            margin = ((revenue - cost - spent) / revenue * 100) if revenue > 0 else 0

            results.append(AdSpendByProduct(
                product_sku=sku,
                product_name=pd["name"] or sku,
                channel=channel,
                total_budget=round(spend_info["budget"], 2),
                total_spent=round(spent, 2),
                revenue=round(revenue, 2),
                orders_count=orders,
                roas=round(roas, 2),
                acos=round(acos, 1),
                margin_percent=round(margin, 1),
            ))

        results.sort(key=lambda x: x.total_spent, reverse=True)
        return results

    @staticmethod
    def upsert_weekly(session: Session, entry: AdSpendWeeklyCreate) -> List[AdSpendResponse]:
        """
        Divide weekly budget by 7 and upsert 7 daily records.
        """
        daily_budget = round(entry.weekly_budget / 7, 2)
        total_assigned = daily_budget * 6
        last_day_budget = round(entry.weekly_budget - total_assigned, 2)

        daily_entries = []
        for i in range(7):
            budget = daily_budget if i < 6 else last_day_budget
            current_date = entry.week_start_date + timedelta(days=i)
            
            # Fetch existing to preserve 'spent' if it exists
            existing = session.execute(
                select(AdSpend).where(
                    and_(
                        AdSpend.product_sku == entry.product_sku,
                        AdSpend.channel == entry.channel.upper(),
                        AdSpend.spend_date == current_date,
                    )
                )
            ).scalar_one_or_none()

            spent = existing.spent if existing else 0.0
            
            daily_entries.append(AdSpendCreate(
                product_sku=entry.product_sku,
                channel=entry.channel,
                spend_date=current_date,
                budget=budget,
                spent=spent
            ))

        return AdsService.upsert_batch(session, daily_entries)

    @staticmethod
    def get_weekly_grid(session: Session, week_start: date) -> List[AdSpendWeeklyGrid]:
        """
        Returns data for a 7-day grid starting at week_start.
        """
        week_end = week_start + timedelta(days=6)
        
        # 1. Get spend records
        query = select(AdSpend).where(
            AdSpend.spend_date >= week_start,
            AdSpend.spend_date <= week_end
        )
        records = session.execute(query).scalars().all()

        # Group by (sku, channel)
        grouped: Dict[Tuple[str, str], List[AdSpend]] = defaultdict(list)
        for r in records:
            grouped[(r.product_sku, r.channel.upper())].append(r)

        # 2. Get product names for context
        # We can borrow this from AnalyticsService inventory costs or similar
        inv_costs = AnalyticsService._get_inventory_costs(session)
        # Actually, let's just get the most common name from Sale.items if needed, 
        # but for the grid, SKU+Channel is usually enough. 
        # We'll try to find names from recent sales if possible.
        
        results = []
        for (sku, channel), day_records in grouped.items():
            # Build 7-day list
            days_map = {r.spend_date: r for r in day_records}
            days_list = []
            total_budget = 0.0
            total_spent = 0.0
            
            for i in range(7):
                d = week_start + timedelta(days=i)
                r = days_map.get(d)
                grid_day = AdSpendDailyGrid(
                    date=d,
                    budget=r.budget if r else 0.0,
                    spent=r.spent if r else 0.0
                )
                days_list.append(grid_day)
                total_budget += grid_day.budget
                total_spent += grid_day.spent

            results.append(AdSpendWeeklyGrid(
                product_sku=sku,
                channel=channel,
                week_start_date=week_start,
                weekly_budget=round(total_budget, 2),
                weekly_spent=round(total_spent, 2),
                days=days_list
            ))

        return results

    @staticmethod
    def delete_weekly(session: Session, product_sku: str, channel: str, week_start: date) -> int:
        """
        Deletes all 7 daily records for a given SKU, channel and week.
        """
        week_end = week_start + timedelta(days=6)
        query = select(AdSpend).where(
            and_(
                AdSpend.product_sku == product_sku,
                AdSpend.channel == channel.upper(),
                AdSpend.spend_date >= week_start,
                AdSpend.spend_date <= week_end,
            )
        )
        records = session.execute(query).scalars().all()
        count = len(records)
        for r in records:
            session.delete(r)
        session.commit()
        return count
