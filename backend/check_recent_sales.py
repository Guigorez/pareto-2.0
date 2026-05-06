from sqlmodel import Session, create_engine, select
from app.modules.sales.models import Sale
from datetime import date, timedelta
import os

# Connect to database using URL from .env
DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

with Session(engine) as session:
    # Set a reference date for "today" if we are in a demo/historical mode
    # For now, let's just check the last 30 days to see what's there
    today = date.today()
    thirty_days_ago = today - timedelta(days=30)
    
    print(f"Checking sales from {thirty_days_ago} to {today}...")
    
    stmt = select(Sale).where(Sale.issue_date >= thirty_days_ago)
    sales = session.exec(stmt).all()
    
    print(f"Found {len(sales)} sales in the last 30 days.")
    
    # Also check the max issue_date in the database
    max_date_stmt = select(Sale).order_by(Sale.issue_date.desc()).limit(1)
    max_sale = session.exec(max_date_stmt).first()
    if max_sale:
        print(f"Latest sale in DB: {max_sale.issue_date}")
        
        # If latest sale is old, check 7 days before THAT date
        seven_days_ago = max_sale.issue_date - timedelta(days=7)
        print(f"Checking sales for the 'last 7 days' relative to {max_sale.issue_date} (from {seven_days_ago})...")
        stmt_recent = select(Sale).where(Sale.issue_date >= seven_days_ago, Sale.issue_date <= max_sale.issue_date)
        recent_sales = session.exec(stmt_recent).all()
        print(f"Found {len(recent_sales)} sales in that 7-day period.")
        
        for sale in recent_sales[:5]:
            print(f"Sale ID: {sale.id}, Date: {sale.issue_date}, Total: {sale.total_value}")
    else:
        print("No sales found in database.")
