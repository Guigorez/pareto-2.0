import asyncio
import os
import sys
import json

# Add project root to path
sys.path.append(os.getcwd())

from app.core.database import get_async_session
from sqlalchemy import text

async def main():
    print("[INIT] Searching for Goal Pricing in App DB...")
    
    async for db in get_async_session():
        try:
            # Search goal_products for SKUs 5000, 5001
            query = """
                SELECT product_code, product_name, weekly_config 
                FROM goal_products 
                WHERE product_code IN ('5000', '5001')
            """
            res = await db.execute(text(query))
            rows = res.fetchall()
            
            if not rows:
                print("[WARN] No matching records found in goal_products table.")
            else:
                print(f"[RESULT] Found {len(rows)} goals:")
                for row in rows:
                    config = json.loads(row.weekly_config) if row.weekly_config else []
                    prices = [w.get("price") for w in config if "price" in w]
                    print(f"  - SKU: {row.product_code} | Name: {row.product_name}")
                    print(f"    Prices in Goal: {prices}")
                
        except Exception as e:
            print(f"[ERROR] Query failed: {e}")
        break

if __name__ == "__main__":
    asyncio.run(main())
