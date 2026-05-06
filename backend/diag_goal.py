import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__)))

from sqlmodel import Session, select
from app.modules.sales.models import SmartGoal, GoalProduct
from app.core.database import engine

with Session(engine) as session:
    products = session.exec(select(GoalProduct).where(GoalProduct.product_code.like('%5018%'))).all()
    for p in products:
        goal = session.exec(select(SmartGoal).where(SmartGoal.id == p.goal_id)).first()
        print(f"Goal id: {goal.id}, Year: {goal.year}, Month: {goal.month}")
        print(f"Product: {p.product_code}, Name: {p.product_name}")
        print(f"Config: {p.weekly_config}")
