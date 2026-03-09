
from sqlalchemy import text
from app.core.database import engine

def count_sales():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT COUNT(*) FROM sales")).scalar()
        print(f"Total Sales in DB: {res}")
        
        last = conn.execute(text("SELECT id, erp_order_id, issue_date, created_at FROM sales ORDER BY id DESC LIMIT 5")).all()
        print("\n--- Last 5 Sales ---")
        for row in last:
            print(f"ID: {row.id} | ERP ID: {row.erp_order_id} | Issue: {row.issue_date} | Created: {row.created_at}")

if __name__ == "__main__":
    count_sales()
