from datetime import datetime
from typing import List, Optional, Dict, Sequence
import json
from sqlmodel import Session, select, desc
from app.modules.sales.models import SmartGoal, GoalProduct

class GoalsService:
    @staticmethod
    def get_goal_by_period(session: Session, year: int, month: int) -> Optional[SmartGoal]:
        statement = select(SmartGoal).where(SmartGoal.year == year, SmartGoal.month == month)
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
        products_data: List[Dict],
        status: str = "draft"
    ) -> SmartGoal:
        # 1. Get or Create Goal
        goal = GoalsService.get_goal_by_period(session, year, month)
        if not goal:
            goal = SmartGoal(year=year, month=month, status=status)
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
                p_volume = sum(w.get("volume", 0) for w in weekly_config)
                p_revenue = sum(w.get("volume", 0) * w.get("price", 0.0) for w in weekly_config)
                
                total_items += p_volume
                total_revenue += p_revenue
                
                new_p = GoalProduct(
                    goal_id=goal.id,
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
    def get_all_cycles(session: Session) -> List[Dict]:
        statement = select(SmartGoal).order_by(desc(SmartGoal.year), desc(SmartGoal.month))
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
