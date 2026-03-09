
from sqlalchemy import text
from app.core.database import engine

def deep_check():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT id, product_sku, channel, spend_date, TYPEOF(spend_date) as dt_type FROM ad_spend WHERE id IN (30, 52)")).all()
        for row in res:
            print(f"ID: {row.id}")
            print(f"  SKU:     repr('{row.product_sku}')")
            print(f"  Channel: repr('{row.channel}')")
            print(f"  Date:    {row.spend_date} (Type: {row.dt_type})")

if __name__ == "__main__":
    deep_check()
