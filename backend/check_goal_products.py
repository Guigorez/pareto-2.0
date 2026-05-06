
from sqlmodel import Session, create_engine, select
from app.modules.sales.models import GoalProduct
import json

DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

def check():
    with Session(engine) as session:
        # Check products for Goal ID 1 (Company 1, March)
        stmt = select(GoalProduct).where(GoalProduct.goal_id == 1)
        products = session.exec(stmt).all()
        print(f"Goal ID 1 has {len(products)} products.")
        for p in products:
            print(f"Product: {p.product_name}, Code: {p.product_code}, Target Vol: {p.target_volume}")

if __name__ == "__main__":
    check()
