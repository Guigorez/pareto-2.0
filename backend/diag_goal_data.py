
import os
from datetime import date
from sqlmodel import Session, create_engine, select
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.models import SmartGoal
import json

DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

def diag():
    with Session(engine) as session:
        today = date.today()
        # Test for April 2026 (assuming current date is around that)
        year = 2026
        month = 4
        
        print(f"--- DIAGNOSTICS FOR {year}-{month:02d} ---")
        
        for company_id in [1, 2]:
            print(f"\n>> Checking Company {company_id}")
            goal = GoalsService.get_goal_by_period(session, year, month, company_id)
            if goal:
                print(f"Goal ID: {goal.id}, Status: {goal.status}")
                progress = GoalsService.get_goal_progress(session, year, month, company_id)
                print("Progress Summary:")
                print(json.dumps({
                    "total_sold_volume": progress.get("total_sold_volume"),
                    "total_actual_revenue": progress.get("total_actual_revenue"),
                    "total_actual_margin_pct": progress.get("total_actual_margin_pct"),
                    "goal_status": progress.get("goal_status")
                }, indent=2))
            else:
                print("No goal found.")

if __name__ == "__main__":
    diag()
