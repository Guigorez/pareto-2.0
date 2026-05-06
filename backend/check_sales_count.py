
from sqlmodel import Session, create_engine, select
from app.modules.sales.models import Sale
from datetime import date

DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

def check():
    with Session(engine) as session:
        for cid in [1, 2]:
            stmt = select(Sale).where(Sale.company_id == cid, Sale.issue_date >= date(2026, 4, 1))
            sales = session.exec(stmt).all()
            print(f"Company {cid} has {len(sales)} sales since 2026-04-01")

if __name__ == "__main__":
    check()
