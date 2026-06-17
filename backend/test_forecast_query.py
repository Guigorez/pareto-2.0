import asyncio
from sqlalchemy import text
from app.core.database import async_session_factory
import sys

async def test_forecast_query():
    async with async_session_factory() as db:
        # Get a random material_id to test
        res = await db.execute(text("SELECT material_id, sku, product_name FROM inventory LIMIT 5;"))
        rows = res.fetchall()
        print("Sample Inventory:")
        for r in rows:
            print(dict(r._mapping))
            
        if not rows:
            print("No inventory found!")
            return
            
        test_material_id = "418"
        print(f"\nTesting for material_id: {test_material_id}")
        
        # Copied logic from _get_sku_sales_series
        clean_sku = test_material_id.strip()
        
        inv_query = text("SELECT material_id FROM inventory WHERE TRIM(sku) = :sku OR CAST(material_id AS TEXT) = :sku LIMIT 1")
        inv_res = await db.execute(inv_query, {"sku": clean_sku})
        inv_row = inv_res.fetchone()
        material_id = inv_row[0] if inv_row else None
        print(f"Matched material_id from inventory: {material_id}")
        
        # Let's see what is inside sale_items table
        res2 = await db.execute(text("SELECT id, sale_id, code, name FROM sale_items LIMIT 10;"))
        rows2 = res2.fetchall()
        print("\nSample Sale_items:")
        for r in rows2:
            print(dict(r._mapping))
            
        # Let's test the JOIN now
        query = text("""
            SELECT s.issue_date, si.quantity
            FROM sales s
            JOIN sale_items si ON s.id = si.sale_id
            WHERE (si.code = :mat_id OR si.code = :sku_str)
              AND s.status NOT IN ('cancelled', 'refunded')
            ORDER BY s.issue_date ASC
            LIMIT 10
        """)
        
        result = await db.execute(query, {
            "mat_id": str(test_material_id),
            "sku_str": clean_sku
        })
        sales = result.fetchall()
        print(f"\nFound {len(sales)} sales rows with the JOIN query")
        
        for sale in sales:
            print(f"Sale date: {sale[0]}, quantity: {sale[1]}")
            
if __name__ == "__main__":
    asyncio.run(test_forecast_query())
