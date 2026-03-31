import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session

async def main():
    print("[LOCAL] Checking local database for SKU 102006...")
    async for db in get_async_session():
        # Check inventory
        print("Checking 'inventory' table...")
        res_inv = await db.execute(text("SELECT * FROM inventory WHERE sku = '102006' OR material_id = 102006"))
        inv_rows = res_inv.fetchall()
        if inv_rows:
            print(f"FOUND in inventory: {inv_rows}")
        else:
            print("Not found in inventory.")
            
        # Check sale_items
        print("Checking 'sale_items' table...")
        res_sales = await db.execute(text("SELECT * FROM sale_items WHERE code = '102006'"))
        sales_rows = res_sales.fetchall()
        if sales_rows:
            print(f"FOUND in sale_items: {sales_rows}")
        else:
            print("Not found in sale_items.")
            
        break

if __name__ == "__main__":
    asyncio.run(main())
