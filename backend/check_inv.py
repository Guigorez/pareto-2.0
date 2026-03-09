
from sqlalchemy import text
from app.core.database import engine

def check_inventory():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT sku, cost_price FROM inventory WHERE sku LIKE '%5009%' OR sku LIKE '%5003%'")).all()
        for row in res:
            print(f"SKU: '{row.sku}' | Cost: {row.cost_price}")

if __name__ == "__main__":
    check_inventory()
