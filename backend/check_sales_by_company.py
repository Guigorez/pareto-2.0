from sqlmodel import Session, create_engine, select, func
from app.modules.sales.models import Sale
from datetime import date, timedelta
import os

DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

with Session(engine) as session:
    print("Checking sales distribution by company_id in the last 7 days...")
    
    # Get max date first
    max_date_stmt = select(Sale).order_by(Sale.issue_date.desc()).limit(1)
    max_sale = session.exec(max_date_stmt).first()
    
    if max_sale:
        ref_date = max_sale.issue_date
        seven_days_ago = ref_date - timedelta(days=7)
        
        stmt = select(Sale.company_id, func.count(Sale.id)).where(
            Sale.issue_date >= seven_days_ago,
            Sale.issue_date <= ref_date
        ).group_by(Sale.company_id)
        
        results = session.exec(stmt).all()
        for company_id, count in results:
            print(f"Company ID: {company_id}, Sales Count: {count}")
    else:
        print("No sales found.")
