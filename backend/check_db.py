
import os
import sys
from datetime import date
from sqlmodel import Session, create_engine, select
from app.modules.sales.models import Sale, SmartGoal, GoalProduct
from app.modules.sales.goals_service import GoalsService
import json

# Setup database connection
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/pareto")
engine = create_engine(DATABASE_URL)

def check_data():
    with Session(engine) as session:
        today = date.today()
        year = today.year
        month = today.month
        company_id = 1 # Assuming company_id 1
        
        print(f"Checking data for {year}-{month:02d}, Company {company_id}")
        
        # Check Goal
        goal = GoalsService.get_goal_by_period(session, year, month, company_id)
        if goal:
            print(f"Goal found: ID={goal.id}, Status={goal.status}, Target Revenue={goal.target_revenue}")
            products = GoalsService.get_goal_products(session, goal.id)
            print(f"Products in goal: {len(products)}")
        else:
            print("No goal found for this month.")
            
        # Check Progress via Service
        progress = GoalsService.get_goal_progress(session, year, month, company_id)
        print("\nProgress Summary:")
        print(json.dumps(progress, indent=2))

if __name__ == "__main__":
    check_data()
