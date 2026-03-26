import asyncio
import os
import sys

# Add project root to path
sys.path.append(os.getcwd())

from app.core.database import get_async_session
from sqlalchemy import text

async def main():
    print("[INIT] Searching for Fritadeira 12L in App DB...")
    
    async for db in get_async_session():
        try:
            # Wide search for Fritadeira 12L
            query = """
                SELECT id, material_id, sku, product_name, company_id 
                FROM inventory 
                WHERE product_name ILIKE '%fritadeira%12l%' 
                OR sku ILIKE '%416%' 
                OR sku ILIKE '%417%'
                LIMIT 20
            """
            res = await db.execute(text(query))
            rows = res.fetchall()
            
            if not rows:
                print("[WARN] No matching products found in inventory table.")
            else:
                print(f"[RESULT] Found {len(rows)} matching products:")
                for row in rows:
                    print(f"  - ID: {row.id} | ERP_ID: {row.material_id} | SKU: {row.sku} | Name: {row.product_name} | CoID: {row.company_id}")
                
        except Exception as e:
            print(f"[ERROR] Query failed: {e}")
        break

if __name__ == "__main__":
    asyncio.run(main())
