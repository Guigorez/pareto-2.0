import json
from datetime import date
from sqlmodel import Session
from app.modules.sales.ads_service import AdsService

class AdsContextBuilder:
    @staticmethod
    def build_daily_context(session: Session, company_id: int, target_date: date) -> str:
        """
        Builds a JSON context string containing the performance metrics of the given target_date.
        Reuses AdsService.get_weekly_grid to calculate ACOS, TACOS, Budget, Spent, and Orders.
        """
        # We pass week_start = target_date so the first day of the returned grid (days[0]) is target_date.
        grid_data = AdsService.get_weekly_grid(session, company_id, week_start=target_date)
        
        report = {
            "target_date": target_date.isoformat(),
            "global_metrics": {
                "total_budget": 0.0,
                "total_spent": 0.0,
                "total_orders_with_ads": 0,
                "total_orders": 0,
            },
            "campaigns": []
        }
        
        for row in grid_data:
            if not row.days:
                continue
            
            # The first day in the grid is our target_date
            day_data = row.days[0]
            
            # Skip if there's no activity
            if day_data.spent == 0 and day_data.budget == 0 and day_data.orders_with_ads == 0:
                continue
            
            report["global_metrics"]["total_budget"] += day_data.budget
            report["global_metrics"]["total_spent"] += day_data.spent
            report["global_metrics"]["total_orders_with_ads"] += day_data.orders_with_ads
            report["global_metrics"]["total_orders"] += day_data.total_orders
            
            report["campaigns"].append({
                "product_name": row.product_name,
                "product_sku": row.product_sku,
                "channel": row.channel,
                "budget": day_data.budget,
                "spent": day_data.spent,
                "orders_with_ads": day_data.orders_with_ads,
                "total_orders": day_data.total_orders,
                "acos": day_data.acos,
                "tacos": day_data.tacos
            })
            
        return json.dumps(report, indent=2, ensure_ascii=False)
