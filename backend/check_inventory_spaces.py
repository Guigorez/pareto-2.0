
from sqlmodel import Session, create_engine, select
from app.modules.inventory.models import Inventory

DATABASE_URL = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_engine(DATABASE_URL)

def check():
    with Session(engine) as session:
        stmt = select(Inventory).limit(5)
        rows = session.exec(stmt).all()
        for r in rows:
            print(f"Material ID: '{r.material_id}', SKU: '{r.sku}'")

if __name__ == "__main__":
    check()
