import sys
import os
import json
from datetime import date
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from sqlmodel import Session, select
from sqlalchemy import create_engine
from app.modules.sales.models import SmartGoal, GoalProduct
from app.core.config import settings

engine = create_engine(settings.DATABASE_URL.replace("sqlite:///", "sqlite+pysqlite:///"))

def test_luneta_price():
    with Session(engine) as session:
        today = date.today()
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
            config = json.loads(p.weekly_config)
            print(f"SKU: {p.product_code}, Name: {p.product_name}, Config: {config}")

if __name__ == "__main__":
    test_luneta_price()
