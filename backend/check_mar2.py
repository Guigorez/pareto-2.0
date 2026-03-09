
from sqlalchemy import text
from app.core.database import engine

def check_mar2():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT id, product_sku, channel, spend_date, spent, budget FROM ad_spend WHERE product_sku LIKE '%5003%' AND spend_date = '2026-03-02'")).all()
        for row in res:
            print(f"ID: {row.id} | SKU: '{row.product_sku}' | Channel: {row.channel} | Date: {row.spend_date} | Spent: {row.spent} | Budget: {row.budget}")

if __name__ == "__main__":
    check_mar2()
