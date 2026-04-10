from datetime import date
from sqlalchemy import text
from app.core.database import _sync_engine as engine

def check_sales():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT COUNT(1) FROM sales"))
        print(f"Total sales in DB: {res.scalar()}")
        
        today = date.today()
        res_today = conn.execute(text(f"SELECT COUNT(1) FROM sales WHERE issue_date = '{today}'"))
        print(f"Sales for today ({today}): {res_today.scalar()}")

        # Check yesterday just in case
        yesterday = today.replace(day=today.day - 1)
        res_yest = conn.execute(text(f"SELECT COUNT(1) FROM sales WHERE issue_date = '{yesterday}'"))
        print(f"Sales for yesterday ({yesterday}): {res_yest.scalar()}")

if __name__ == '__main__':
    check_sales()
