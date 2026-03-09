
from sqlalchemy import text
from app.core.database import engine

def check_mixers():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT material_id, sku, product_name FROM inventory WHERE product_name LIKE '%Mixer%'")).all()
        for row in res:
            print(f"ID: {row.material_id} | SKU: '{row.sku}' | Name: {row.product_name}")

if __name__ == "__main__":
    check_mixers()
