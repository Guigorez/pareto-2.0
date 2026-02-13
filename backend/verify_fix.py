import sys
import os
import asyncio
import json
from sqlalchemy import text
from app.core.config import settings
from app.core.database import get_async_session

# Add backend directory to sys.path
sys.path.append(os.getcwd())

async def verify():
    async for session in get_async_session():
        try:
            print("\n--- LOADING INVENTORY ---")
            result = await session.execute(text("SELECT material_id, product_name FROM inventory"))
            inventory_rows = result.fetchall()
            
            # Map ID -> True, Name -> True
            inv_ids = {row.material_id for row in inventory_rows}
            inv_names = {row.product_name.strip().upper() for row in inventory_rows if row.product_name}
            
            print(f"Loaded {len(inv_ids)} inventory items.")

            print("\n--- LOADING SALES ---")
            result = await session.execute(text("SELECT items FROM sales LIMIT 50"))
            sales_rows = result.fetchall()
            
            print("\n--- TESTING MATCH LOGIC ---")
            matches_by_id = 0
            matches_by_name = 0
            scanned_items = 0
            
            for row in sales_rows:
                try:
                    items = json.loads(row.items) if isinstance(row.items, str) else row.items
                    if not items: continue
                    for item in items:
                        scanned_items += 1
                        
                        # 1. Try ID
                        code = item.get("code")
                        matched = False
                        if code:
                            try:
                                code_int = int(code)
                                if code_int in inv_ids:
                                    matches_by_id += 1
                                    matched = True
                            except:
                                pass
                        
                        # 2. Try Name if not matched
                        if not matched:
                            s_name = (item.get("name") or "").strip().upper()
                            if s_name in inv_names:
                                matches_by_name += 1
                                matched = True
                except:
                    pass
            
            print(f"Total Scanned Sales Items: {scanned_items}")
            print(f"Matches by ID: {matches_by_id}")
            print(f"Matches by Name (Fallback): {matches_by_name}")
            print(f"Total Matches: {matches_by_id + matches_by_name}")
            
            if scanned_items > 0:
                print(f"Match Rate: {((matches_by_id + matches_by_name) / scanned_items) * 100:.1f}%")

        except Exception as e:
            print(f"Error: {e}")
        break

if __name__ == "__main__":
    import platform
    if platform.system() == 'Windows':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(verify())
