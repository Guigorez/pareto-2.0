import json
from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence

from sqlmodel import Session, desc, select

from app.modules.sales.models import GoalProduct, SmartGoal


class GoalsService:
    @staticmethod
    def get_goal_by_period(session: Session, year: int, month: int, company_id: int) -> Optional[SmartGoal]:
        statement = select(SmartGoal).where(SmartGoal.company_id == company_id, SmartGoal.year == year, SmartGoal.month == month)
        return session.exec(statement).first()


    @staticmethod
    def get_goal_products(session: Session, goal_id: int) -> Sequence[GoalProduct]:
        statement = select(GoalProduct).where(GoalProduct.goal_id == goal_id)
        return session.exec(statement).all()

    @staticmethod
    def save_goal(
        session: Session, 
        year: int, 
        month: int, 
        company_id: int,
        products_data: List[Dict],
        status: str = "draft"
    ) -> SmartGoal:

        # 1. Get or Create Goal
        goal = GoalsService.get_goal_by_period(session, year, month, company_id)
        if not goal:
            goal = SmartGoal(year=year, month=month, company_id=company_id, status=status)
            session.add(goal)
            session.commit()
            session.refresh(goal)

        else:
            goal.status = status
            goal.updated_at = datetime.utcnow()
            session.add(goal)

        # 2. Update Products
        # For simplicity in this version, we delete and recreate product goals for the month
        # In a production environment, we'd do a more careful upsert
        if goal.id is not None:
            existing_products = GoalsService.get_goal_products(session, goal.id)
            for p in existing_products:
                session.delete(p)
        
        total_revenue = 0.0
        total_items = 0
        
        if goal.id is not None:
            for p_data in products_data:
                # Calculate total volume and revenue for this product
                weekly_config = p_data.get("weekly_config", [])
                
                # Use weekly config sum if it exists, otherwise use the target_volume passed from the frontend (monthly step)
                if weekly_config:
                    p_volume = sum(w.get("volume", 0) for w in weekly_config)
                else:
                    p_volume = p_data.get("target_volume", 0)
                    
                p_revenue = sum(w.get("volume", 0) * w.get("price", 0.0) for w in weekly_config)
                
                total_items += p_volume
                total_revenue += p_revenue
                
                new_p = GoalProduct(
                    goal_id=goal.id,
                    company_id=company_id,
                    product_code=p_data["product_code"],
                    product_name=p_data["product_name"],
                    target_volume=p_volume,
                    weekly_config=json.dumps(weekly_config)
                )

                session.add(new_p)
        
        # 3. Update Global Goal Totals
        goal.target_revenue = round(total_revenue, 2)
        goal.target_items = total_items
        session.add(goal)
        
        session.commit()
        session.refresh(goal)
        return goal

    @staticmethod
    def delete_goal(session: Session, year: int, month: int, company_id: int) -> bool:
        goal = GoalsService.get_goal_by_period(session, year, month, company_id)

        if not goal:
            return False
            
        if goal.id is not None:
            # Delete associated products first
            products = GoalsService.get_goal_products(session, goal.id)
            for p in products:
                session.delete(p)
                
            # Delete the goal itself
            session.delete(goal)
            session.commit()
            return True
        return False

    @staticmethod
    def get_goal_context(session: Session, year: int, month: int, company_id: int) -> Dict[str, Any]:

        """Calculates previous month sales and goals context."""
        import calendar
        from datetime import date

        from app.modules.sales.analytics_service import AnalyticsService
        
        if month == 1:
            prev_year = year - 1
            prev_month = 12
        else:
            prev_year = year
            prev_month = month - 1
            
        # 1. Get previous month goal
        prev_goal = GoalsService.get_goal_by_period(session, prev_year, prev_month, company_id)

        prev_goal_products = {}
        if prev_goal and prev_goal.id is not None:
            products = GoalsService.get_goal_products(session, prev_goal.id)
            for p in products:
                prev_goal_products[p.product_code] = p.target_volume
                
        # 2. Get previous month sales
        _, last_day = calendar.monthrange(prev_year, prev_month)
        start_date = date(prev_year, prev_month, 1)
        end_date = date(prev_year, prev_month, last_day)
        
        sales = AnalyticsService.get_sales_by_period(session, start_date, end_date, company_id)

        
        product_sales = {}
        for sale in sales:
            items = AnalyticsService._parse_sale_items(sale)
            for item in items:
                code = str(item.get("code") or "").strip()
                if not code:
                    continue
                qty = float(item.get("quantity") or 0)
                product_sales[code] = product_sales.get(code, 0) + int(qty)
                
        # 3. Combine results
        results = []
        all_codes = set(prev_goal_products.keys()).union(set(product_sales.keys()))
        
        for code in all_codes:
            sales_qty = product_sales.get(code, 0)
            goal_qty = prev_goal_products.get(code)
            
            success_rate = None
            if goal_qty and goal_qty > 0:
                success_rate = round((sales_qty / goal_qty) * 100, 2)
                
            results.append({
                "product_code": code,
                "last_month_sales": sales_qty,
                "last_month_goal": goal_qty,
                "success_rate": success_rate
            })
            
        return {
            "year": year,
            "month": month,
            "previous_year": prev_year,
            "previous_month": prev_month,
            "products": results
        }

    @staticmethod
    def get_goal_progress(session: Session, year: int, month: int, company_id: int) -> Dict[str, Any]:

        """Calculates current month progress crossing goals with real sales."""
        import calendar
        from datetime import date, datetime

        from app.modules.sales.analytics_service import AnalyticsService
        from app.modules.sales.period_utils import (
            get_period_number,
            get_periods_for_month,
        )
        
        # 1. Get the current month goal
        goal = GoalsService.get_goal_by_period(session, year, month, company_id)

        if not goal or goal.id is None:
            return {
                "year": year,
                "month": month,
                "goal_status": "none",
                "total_target_volume": 0,
                "total_sold_volume": 0,
                "total_target_revenue": 0.0,
                "total_actual_revenue": 0.0,
                "progress_pct": 0,
                "days_remaining": 0,
                "current_period": 0,
                "products": [],
                "period_evolution": []
            }

        goal_products = {}
        target_revenue = 0.0
        target_volume = 0
        products = GoalsService.get_goal_products(session, goal.id)
        for p in products:
            weekly_cfg = []
            if p.weekly_config:
                try:
                    weekly_cfg = json.loads(p.weekly_config)
                except Exception:
                    pass
            rev = sum(w.get("volume", 0) * w.get("price", 0.0) for w in weekly_cfg)
            target_revenue += rev
            target_volume += p.target_volume
            
            goal_products[p.product_code] = {
                "product_code": p.product_code,
                "product_name": p.product_name,
                "target_volume": p.target_volume,
                "projected_revenue": rev,
                "sold_volume": 0,
                "actual_revenue": 0.0
            }
                
        # 2. Get real sales for the month
        _, last_day = calendar.monthrange(year, month)
        start_date = date(year, month, 1)
        end_date = date(year, month, last_day)
        
        sales = AnalyticsService.get_sales_by_period(session, start_date, end_date, company_id)

        
        # We need period evolution too
        month_periods = get_periods_for_month(year, month)
        # Initialize periods dict mapped by period number
        evolution_dict = {
            p["number"]: {
                "period": p["number"], 
                "label": f"{p['start'][8:10]}/{p['start'][5:7]}-{p['end'][8:10]}/{p['end'][5:7]}", 
                "cumulative_sold": 0, 
                "daily_sold": 0
            } for p in month_periods
        }
        
        today = date.today()
        current_period_num = get_period_number(today)
        days_remaining = (end_date - today).days if today <= end_date else 0
        if days_remaining < 0:
            days_remaining = 0
            
        total_sold_volume = 0
        total_actual_revenue = 0.0
        
        for sale in sales:
            sale_date = sale.issue_date.date() if isinstance(sale.issue_date, datetime) else sale.issue_date
            sale_period = get_period_number(sale_date)
            
            items = AnalyticsService._parse_sale_items(sale)
            sale_qty = 0
            for item in items:
                code = str(item.get("code") or "").strip()
                qty = float(item.get("quantity") or 0)
                price = float(item.get("unit_price") or 0)
                
                # Check if it's a goal product
                if code in goal_products:
                    goal_products[code]["sold_volume"] += int(qty)
                    goal_products[code]["actual_revenue"] += (qty * price)
                    
                total_sold_volume += int(qty)
                total_actual_revenue += (qty * price)
                sale_qty += int(qty)
                
            # Add to evolution
            if sale_period in evolution_dict:
                evolution_dict[sale_period]["daily_sold"] += sale_qty
                
        # Cumulative logic
        cumulative = 0
        evolution_list = []
        for p in sorted(evolution_dict.keys()):
            cumulative += evolution_dict[p]["daily_sold"]
            evolution_list.append({
                "period": evolution_dict[p]["period"],
                "label": evolution_dict[p]["label"],
                "cumulative_sold": cumulative
            })
            
        # 3. Format product list
        product_list = []
        for code, data in goal_products.items():
            progress_pct = 0
            if data["target_volume"] > 0:
                progress_pct = round((data["sold_volume"] / data["target_volume"]) * 100)
            data["progress_pct"] = progress_pct
            
            # Avoid float rounding issues
            data["actual_revenue"] = round(data["actual_revenue"], 2)
            data["projected_revenue"] = round(data["projected_revenue"], 2)
            
            product_list.append(data)
            
        # Sort products by progress ascending (worst performers first) to highlight what needs attention
        product_list.sort(key=lambda x: x["progress_pct"])
        
        overall_progress = 0
        if target_volume > 0:
            overall_progress = round((total_sold_volume / target_volume) * 100)
            
        return {
            "year": year,
            "month": month,
            "goal_status": goal.status,
            "total_target_volume": target_volume,
            "total_sold_volume": total_sold_volume,
            "total_target_revenue": round(target_revenue, 2),
            "total_actual_revenue": round(total_actual_revenue, 2),
            "progress_pct": overall_progress,
            "days_remaining": days_remaining,
            "current_period": current_period_num,
            "products": product_list,
            "period_evolution": evolution_list
        }

    @staticmethod
    def get_all_cycles(session: Session, company_id: int) -> List[Dict]:
        statement = select(SmartGoal).where(SmartGoal.company_id == company_id).order_by(desc(SmartGoal.year), desc(SmartGoal.month))
        goals = session.exec(statement).all()

        
        results = []
        month_names = {
            1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril",
            5: "Maio", 6: "Junho", 7: "Julho", 8: "Agosto",
            9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro"
        }
        
        for g in goals:
            results.append({
                "id": g.id,
                "period": f"{g.year}-{g.month:02d}",
                "month_name": month_names.get(g.month, ""),
                "year": g.year,
                "target_revenue": g.target_revenue,
                "target_items": g.target_items,
                "status": g.status
            })
        return results
