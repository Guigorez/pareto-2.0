from datetime import date

from sqlalchemy import desc, func
from sqlmodel import Session, select

from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.models import Sale
from app.modules.sales.product_filters import (
    filter_items_excluding_products,
    parse_items,
)
from app.modules.sales.schemas import (
    BuyerProfileMetrics,
    RegionPerformance,
    StatePerformance,
)


class BuyerAnalyticsService:
    @staticmethod
    def get_buyer_metrics(
        session: Session,
        start_date: date,
        end_date: date,
        company_id: int,
        exclude_air_fryer: bool = False,
    ) -> BuyerProfileMetrics:
        """
        Aggregates buyer profile data from local synced sales.
        Analysis includes:
        - Gender distribution
        - Geographic performance (States)
        - Freight vs Ticket analysis
        """
        
        # 1. Demographics (Gender)
        # Group by gender and sum revenue
        excluded_sale_ids: set[int] = set()
        if exclude_air_fryer:
            sales_rows = session.exec(
                select(Sale.id, Sale.items)
                .where(
                    Sale.company_id == company_id,
                    Sale.issue_date >= start_date,
                    Sale.issue_date <= end_date,
                )
            ).all()
            sale_items_map = AnalyticsService._get_sale_items_map(
                session, [int(sid) for sid, _ in sales_rows if sid is not None], company_id
            )
            for sale_id, raw_items in sales_rows:
                norm = sale_items_map.get(int(sale_id))
                if norm:
                    items = [{"name": si.name} for si in norm]
                else:
                    items = parse_items(raw_items)
                filtered = filter_items_excluding_products(items)
                if len(filtered) != len(items):
                    excluded_sale_ids.add(int(sale_id))

        gender_query = (
            select(
                Sale.gender,
                func.sum(Sale.total_value).label("revenue")
            )
            .where(
                Sale.company_id == company_id,
                Sale.issue_date >= start_date,
                Sale.issue_date <= end_date,
            )
            .group_by(Sale.gender)
        )
        if excluded_sale_ids:
            gender_query = gender_query.where(~Sale.id.in_(excluded_sale_ids))  # type: ignore[attr-defined]
        gender_stats = session.exec(gender_query).all()
        
        # Normalize gender keys
        gender_map = {g: (r or 0.0) for g, r in gender_stats}
        
        # Common variations in ERPs
        valid_m = ["M", "Masculino", "MASCULINO", "Homem"]
        valid_f = ["F", "Feminino", "FEMININO", "Mulher"]
        
        total_m = sum(v for k, v in gender_map.items() if str(k).upper() in valid_m)
        total_f = sum(v for k, v in gender_map.items() if str(k).upper() in valid_f)
        
        # Everything else is Undefined/Corporate/Other
        total_u = sum(v for k, v in gender_map.items() if str(k).upper() not in valid_m and str(k).upper() not in valid_f)

        # 2. Geographic (Top States)
        state_query = (
             select(
                Sale.uf,
                func.sum(Sale.total_value).label("revenue"),
                func.count(Sale.id).label("orders"),
                func.sum(Sale.freight_value).label("freight")
             )
             .where(
                Sale.company_id == company_id,
                Sale.issue_date >= start_date,
                Sale.issue_date <= end_date,
             )
             .where(Sale.uf != None)
             .group_by(Sale.uf)
             .order_by(desc("revenue"))
        )
        if excluded_sale_ids:
            state_query = state_query.where(~Sale.id.in_(excluded_sale_ids))  # type: ignore[attr-defined]
        state_stats = session.exec(state_query).all()
        
        # Calculate total revenue for share %
        total_period_revenue = sum((s[1] or 0.0) for s in state_stats)
        if total_period_revenue == 0: 
            total_period_revenue = 1.0 # Avoid division by zero
            
        top_states = []
        regional_data = []
        
        for uf, revenue, orders, freight in state_stats:
            rev_val = revenue or 0.0
            ord_val = orders or 0
            freight_val = freight or 0.0
            
            # State Performance List
            top_states.append(StatePerformance(
                uf=uf,
                total_revenue=rev_val,
                orders_count=ord_val,
                share_percent=(rev_val / total_period_revenue) * 100
            ))
            
            # Regional Data for Scatter Plot
            avg_ticket = rev_val / ord_val if ord_val > 0 else 0.0
            avg_freight = freight_val / ord_val if ord_val > 0 else 0.0
            freight_share = (freight_val / rev_val) * 100 if rev_val > 0 else 0.0
            
            regional_data.append(RegionPerformance(
                region_name=uf,
                avg_ticket=round(avg_ticket, 2),
                avg_freight=round(avg_freight, 2),
                freight_share=round(freight_share, 2),
                orders_volume=ord_val
            ))

        # 3. National Logistics Stats
        # Aggregate from regional data to ensure consistency
        total_freight_national = sum(s[3] or 0.0 for s in state_stats)
        total_orders_national = sum(s[2] or 0 for s in state_stats)
        
        avg_freight_national = total_freight_national / total_orders_national if total_orders_national > 0 else 0.0
        freight_share_national = (total_freight_national / total_period_revenue) * 100
        
        return BuyerProfileMetrics(
            total_sales_gender_m=round(total_m, 2),
            total_sales_gender_f=round(total_f, 2),
            total_sales_gender_u=round(total_u, 2),
            top_states=top_states,
            avg_freight_national=round(avg_freight_national, 2),
            freight_share_national=round(freight_share_national, 2),
            regional_data=regional_data
        )
