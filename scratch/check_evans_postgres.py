import asyncio
import os
import sys
from sqlalchemy import text

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../backend')))

from app.core.database import async_session_factory

async def check_inventory():
    print("--- CHECKING INVENTORY IN POSTGRES (AnimoShop, company_id=1) ---")
    async with async_session_factory() as session:
        # Search for products in company 1
        query = text("""
            SELECT id, company_id, material_id, product_name, sku, cost_price 
            FROM inventory 
            WHERE company_id = 1 AND (product_name LIKE :pattern OR sku LIKE :pattern)
        """)
        
        # Let's search for "EVANS"
        res = await session.execute(query, {"pattern": "%EVANS%"})
        rows = res.fetchall()
        
        if rows:
            print("Found EVANS products:")
            for r in rows:
                print(f"  ID: {r.id} | Material ID: {r.material_id} | SKU: {r.sku} | Name: {r.product_name} | Cost: {r.cost_price}")
        else:
            print("No EVANS products found in Postgres inventory.")

if __name__ == "__main__":
    asyncio.run(check_inventory())
