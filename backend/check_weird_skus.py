
from sqlalchemy import text
from app.core.database import engine

def check_skus():
    with engine.connect() as conn:
        print("--- Checking ad_spend for specific SKUs ---")
        rows = conn.execute(text("SELECT id, product_sku, channel, spent FROM ad_spend WHERE product_sku LIKE '%619%' OR product_sku LIKE '%479%'")).all()
        if not rows:
            print("  No records found for '619' or '479'.")
        for row in rows:
            print(f"ID: {row.id} | SKU: '{row.product_sku}' | Channel: {row.channel} | Spent: {row.spent}")

        print("\n--- Checking all ad_spend records with Spent > 1 ---")
        rows = conn.execute(text("SELECT id, product_sku, channel, spent FROM ad_spend WHERE spent > 1")).all()
        for row in rows:
            print(f"ID: {row.id} | SKU: '{row.product_sku}' | Channel: {row.channel} | Spent: {row.spent}")

if __name__ == "__main__":
    check_skus()
