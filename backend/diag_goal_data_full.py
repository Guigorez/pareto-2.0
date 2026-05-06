
import os
from datetime import date
from sqlmodel import Session, create_engine, select
from app.modules.sales.goals_service import GoalsService
import json

DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

def diag():
    with Session(engine) as session:
        # Test for April 2026
        year = 2026
        month = 4
        company_id = 2
        
        print(f"--- FULL PROGRESS DATA FOR COMPANY {company_id}, {year}-{month:02d} ---")
        progress = GoalsService.get_goal_progress(session, year, month, company_id)
        print(json.dumps(progress, indent=2))

if __name__ == "__main__":
    diag()
