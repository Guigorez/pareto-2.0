import os
from sqlalchemy import create_engine, delete
from sqlmodel import Session, select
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
    
    if len(postings) > 0:
        s.execute(delete(FinancialPosting).where(
            FinancialPosting.company_id == 1,
            FinancialPosting.created_at >= time_threshold
        ))
        
        s.execute(delete(FinancialCategory).where(
            FinancialCategory.company_id == 1,
            FinancialCategory.created_at >= time_threshold
        ))
        s.commit()
        print("Deleted them via bulk delete.")
