import json
from datetime import date, timedelta
from sqlmodel import Session, select, func
from app.modules.sales.ads_service import AdsService
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.inventory.models import Inventory

class AdsContextBuilder:
    @staticmethod
    def build_daily_context(session: Session, company_id: int, target_date: date) -> str:
        """
        Builds a JSON context string containing the performance metrics of the given target_date.
        Reuses AdsService.get_weekly_grid to calculate ACOS, TACOS, Budget, Spent, and Orders.
        Includes clicks, impressions, stock, and 7-day average contribution margin per channel.
        """
        grid_data = AdsService.get_weekly_grid(session, company_id, week_start=target_date)
        
        # Pre-fetch inventory stock
        tracked_skus = [row.product_sku.strip() for row in grid_data if row.product_sku]
        stock_map = {}
        if tracked_skus:
            inv_rows = session.execute(
                select(func.trim(Inventory.sku), Inventory.quantity)
                .where(
                    Inventory.company_id == company_id,
                    func.trim(Inventory.sku).in_(tracked_skus)
                )
            ).all()
            for sku, qty in inv_rows:
                if sku:
                    stock_map[sku] = qty
                    
        # 7-day window for more stable margin calculation (even if no sales on target_date)
        margin_start_date = target_date - timedelta(days=7)
        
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
            
            day_data = row.days[0]
            
            # Skip if there's no activity
            if day_data.spent == 0 and day_data.budget == 0 and day_data.orders_with_ads == 0:
                continue
            
            report["global_metrics"]["total_budget"] += day_data.budget
            report["global_metrics"]["total_spent"] += day_data.spent
            report["global_metrics"]["total_orders_with_ads"] += day_data.orders_with_ads
            report["global_metrics"]["total_orders"] += day_data.total_orders
            
            clean_sku = str(row.product_sku).strip() if row.product_sku else ""
            stock_qty = stock_map.get(clean_sku, 0)
            
            max_margin_percent = 0.0
            if clean_sku:
                from app.modules.sales.models import SmartGoal, GoalProduct
                from app.modules.sales.period_utils import get_period_number
                
                goal = session.execute(
                    select(SmartGoal).where(
                        SmartGoal.company_id == company_id,
                        SmartGoal.year == target_date.year,
                        SmartGoal.month == target_date.month
                    )
                ).scalars().first()
                
                if goal:
                    goal_prod = session.execute(
                        select(GoalProduct).where(
                            GoalProduct.goal_id == goal.id,
                            func.trim(GoalProduct.product_code) == clean_sku
                        )
                    ).scalars().first()
                    
                    if goal_prod and goal_prod.weekly_config:
                        current_period = get_period_number(target_date)
                        try:
                            weekly_cfg = json.loads(goal_prod.weekly_config)
                            # In Luneta, the target margin is stored in the 'price' field
                            for cfg in weekly_cfg:
                                if cfg.get("period") == current_period:
                                    max_margin_percent = float(cfg.get("price", 0.0))
                                    break
                        except Exception:
                            pass
            
            report["campaigns"].append({
                "product_name": row.product_name,
                "product_sku": row.product_sku,
                "channel": row.channel,
                "budget": day_data.budget,
                "spent": day_data.spent,
                "impressions": day_data.impressions,
                "clicks": day_data.clicks,
                "orders_with_ads": day_data.orders_with_ads,
                "total_orders": day_data.total_orders,
                "acos": day_data.acos,
                "tacos": day_data.tacos,
                "max_margin_percent": round(max_margin_percent, 2),
                "stock": stock_qty
            })
            
        return json.dumps(report, indent=2, ensure_ascii=False)
