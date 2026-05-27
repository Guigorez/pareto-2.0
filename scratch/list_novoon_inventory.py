import asyncio
import os
import sys
from sqlalchemy import text

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../backend')))

from app.core.database import async_session_factory

async def check_inventory():
    async with async_session_factory() as session:
        result = await session.execute(text(
            "SELECT sku, product_name, cost_price FROM inventory WHERE company_id = 2 ORDER BY sku"
        ))
        rows = result.fetchall()
        print(f"Total inventory items for Novoon: {len(rows)}")
        for r in rows:
            print(f"SKU: {r.sku} | Name: {r.product_name} | Current Cost: {r.cost_price}")

if __name__ == "__main__":
    asyncio.run(check_inventory())
