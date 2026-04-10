from app.core.database import _sync_engine as engine
from sqlalchemy import text
from datetime import date

def check():
    with engine.connect() as conn:
        res = conn.execute(text(f"SELECT COUNT(1) FROM sales WHERE issue_date = '{date.today()}' AND company_id = 2"))
        print(f'Novoon sales today: {res.scalar()}')

if __name__ == '__main__':
    check()
