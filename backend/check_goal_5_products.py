
from sqlmodel import Session, create_engine, select
from app.modules.sales.models import GoalProduct

DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

def check():
    with Session(engine) as session:
        # Check products for Goal ID 5 (Company 2, April)
        stmt = select(GoalProduct).where(GoalProduct.goal_id == 5)
        products = session.exec(stmt).all()
        print(f"Goal ID 5 has {len(products)} products.")
        for p in products:
            print(f"Product: {p.product_name}, Code: {p.product_code}")

if __name__ == "__main__":
    check()
