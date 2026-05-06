
from sqlmodel import Session, create_engine, select
from app.modules.sales.models import Sale
from datetime import date
import json

DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

def check():
    with Session(engine) as session:
        # Check sales for Company 2 since April 2026
        stmt = select(Sale).where(Sale.company_id == 2, Sale.issue_date >= date(2026, 4, 1))
        sales = session.exec(stmt).all()
        print(f"Company 2 has {len(sales)} sales since 2026-04-01")
        
        target_codes = {'5018', '5019', '5012', '5013', '5002', '5003', '5017', '5016', '5015', '5014', '5000', '5001'}
        matched_sales = 0
        
        for s in sales:
            items = []
            try:
                items = json.loads(s.items_json) if s.items_json else []
            except:
                pass
            
            for item in items:
                code = str(item.get("code") or item.get("sku") or "").strip()
                if code in target_codes:
                    matched_sales += 1
                    break
        
        print(f"Sales matching target codes: {matched_sales}")

if __name__ == "__main__":
    check()
