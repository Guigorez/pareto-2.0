import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__)))

from sqlmodel import Session, select
from app.modules.sales.models import SmartGoal, Sale
from app.core.database import engine

with Session(engine) as session:
    goal = session.exec(select(SmartGoal).where(SmartGoal.id == 5)).first()
    print(f"Goal 5 Company ID: {goal.company_id if goal else 'Not Found'}")
    
    # Check sales in april 2024
    from datetime import date
    sales_count = session.exec(select(Sale).where(Sale.company_id == goal.company_id, Sale.issue_date >= date(2024,4,1), Sale.issue_date <= date(2024,4,30))).all()
    print(f"Sales in April 2024: {len(sales_count)}")
    
    # Check sales in april 2025
    sales_count2 = session.exec(select(Sale).where(Sale.company_id == goal.company_id, Sale.issue_date >= date(2025,4,1), Sale.issue_date <= date(2025,4,30))).all()
    print(f"Sales in April 2025: {len(sales_count2)}")

    # Check sales in april 2026
    sales_count3 = session.exec(select(Sale).where(Sale.company_id == goal.company_id, Sale.issue_date >= date(2026,4,1), Sale.issue_date <= date(2026,4,30))).all()
    print(f"Sales in April 2026: {len(sales_count3)}")
