import os
from sqlalchemy import create_engine
from sqlmodel import Session, select, delete
from app.modules.finance.models import FinancialPosting, FinancialCategory
from datetime import datetime, timedelta
from dotenv import load_dotenv

load_dotenv()
DB_PATH = os.environ.get('DATABASE_URL').replace('postgresql://', 'postgresql+psycopg2://')
engine = create_engine(DB_PATH)

with Session(engine) as s:
    time_threshold = datetime.utcnow() - timedelta(minutes=30)
    
    # Check postings
    stmt_postings = select(FinancialPosting).where(
        FinancialPosting.company_id == 1,
        FinancialPosting.created_at >= time_threshold
    )
    postings = s.exec(stmt_postings).all()
    print(f"Found {len(postings)} postings created in the last 30 minutes for company 1.")
    
    # Check categories
    stmt_cats = select(FinancialCategory).where(
        FinancialCategory.company_id == 1,
        FinancialCategory.created_at >= time_threshold
    )
    cats = s.exec(stmt_cats).all()
    print(f"Found {len(cats)} categories created in the last 30 minutes for company 1.")

    if len(postings) > 0:
        for p in postings:
            s.delete(p)
        for c in cats:
            s.delete(c)
        s.commit()
        print("Deleted them.")
