import sys
import os
import asyncio
import json
from sqlalchemy import text
from app.core.config import settings
from app.core.database import get_async_session

# Add backend directory to sys.path
sys.path.append(os.getcwd())

async def diagnose():
    print(f"DATABASE URL: {settings.DATABASE_URL}")
    
    async for session in get_async_session():
        try:
            print("\n--- INVENTORY TABLE SAMPLE ---")
            # REMOVED sales_period from query as it is not a DB column
            result = await session.execute(text("SELECT product_name, quantity, cost_price, synced_at FROM inventory LIMIT 10"))
            inventory_rows = result.fetchall()
            if not inventory_rows:
                print("Inventory table is EMPTY.")
            
            inv_names = []
            for row in inventory_rows:
                print(f"INV: {row.product_name} | Qty: {row.quantity}")
                if row.product_name:
                    inv_names.append(row.product_name.strip().upper())
                
            print("\n--- SALES TABLE SAMPLE ---")
            result = await session.execute(text("SELECT items, total_value, issue_date FROM sales LIMIT 20"))
            sales_rows = result.fetchall()
            if not sales_rows:
                print("Sales table is EMPTY.")
            
            print("\n--- NAME MATCHING CHECK ---")
            match_count = 0
            scanned_items = 0
            for row in sales_rows:
                try:
                    items = json.loads(row.items) if isinstance(row.items, str) else row.items
                    if not items: continue
                    for item in items:
                        scanned_items += 1
                        s_name = (item.get("name") or "").strip().upper()
                        if s_name in inv_names:
                            match_count += 1
                            print(f"MATCH FOUND: {s_name}")
                        else:
                             # Print first few non-matches to debug
                             if scanned_items < 5:
                                 print(f"NO MATCH: '{s_name}' not in {inv_names[:3]}...")
                except:
                    pass
            
            print(f"\nTotal Scanned Sales Items: {scanned_items}")
            print(f"Total Matches in Sample: {match_count}")

            print("\n--- SQLITE FILE CHECK ---")
            if "sqlite" in settings.DATABASE_URL:
                db_path = settings.DATABASE_URL.replace("sqlite:///", "")
                if os.path.exists(db_path):
                    print(f"DB file exists at: {db_path}, Size: {os.path.getsize(db_path)} bytes")
                else:
                    print(f"DB file NOT FOUND at: {db_path}")

        except Exception as e:
            print(f"Error querying DB: {e}")
            import traceback
            traceback.print_exc()
        break

if __name__ == "__main__":
    import platform
    if platform.system() == 'Windows':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(diagnose())
