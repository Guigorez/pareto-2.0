
from sqlmodel import Session, create_engine, select
from app.modules.sales.models import SmartGoal

DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

def check():
    with Session(engine) as session:
        stmt = select(SmartGoal)
        goals = session.exec(stmt).all()
        print(f"Total goals in DB: {len(goals)}")
        for g in goals:
            print(f"Goal ID: {g.id}, Company: {g.company_id}, Year: {g.year}, Month: {g.month}, Status: {g.status}")

if __name__ == "__main__":
    check()
