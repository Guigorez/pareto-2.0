import sys
import os
import json
from datetime import date
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlmodel import Session, select
from app.core.database import engine
from app.modules.sales.models import SmartGoal, GoalProduct

def test_luneta_price():
    with Session(engine) as session:
        today = date(2026, 6, 29) # From metadata
        goal = session.execute(
            select(SmartGoal).where(
                SmartGoal.year == today.year,
                SmartGoal.month == today.month
            )
        ).scalars().first()
        
        if not goal:
            print("No goal found for this month.")
            return
            
        products = session.execute(
            select(GoalProduct).where(GoalProduct.goal_id == goal.id)
        ).scalars().all()
        
        for p in products:
            config = json.loads(p.weekly_config) if p.weekly_config else []
            print(f"SKU: {p.product_code}, Config: {config}")

if __name__ == "__main__":
    test_luneta_price()
