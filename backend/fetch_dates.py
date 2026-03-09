
from sqlalchemy import text
from app.core.database import engine

def fetch_dates():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT id, product_sku, spend_date, spent, budget FROM ad_spend WHERE spend_date IN ('2026-03-02', '2026-03-08') ORDER BY spend_date, product_sku")).all()
        for row in res:
            print(f"ID: {row.id} | SKU: '{row.product_sku}' | Date: {row.spend_date} | Spent: {row.spent} | Budget: {row.budget}")

if __name__ == "__main__":
    fetch_dates()
