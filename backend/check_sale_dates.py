
from sqlalchemy import text
from app.core.database import engine

def check_dates():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT id, issue_date, TYPEOF(issue_date) as t FROM sales ORDER BY id DESC LIMIT 5")).all()
        for row in res:
            print(f"ID: {row.id} | Date: {repr(row.issue_date)} | Type: {row.t}")

if __name__ == "__main__":
    check_dates()
