import sys
import os
import asyncio
import json
import time
from datetime import date, timedelta
from sqlalchemy import text
from app.core.config import settings
from app.core.database import get_session # Sync session
from app.modules.sales.analytics_service import AnalyticsService

# Add backend directory to sys.path
sys.path.append(os.getcwd())

async def debug_logic():
    # Sync session
    session_gen = get_session()
    session = next(session_gen)
    
    try:
        print("\n--- ROUTER LOGIC BENCHMARK (SYNC) ---")
        
        end_date = date.today()
        start_date = end_date - timedelta(days=30)
        
        print(f"1. Fetching raw sales data ({start_date} to {end_date})...")
        t0 = time.time()
        # Simulate the call in router.py
        raw_sales_rows = AnalyticsService.get_raw_sales_data(session, start_date, end_date)
        t1 = time.time()
        print(f"   Fetched {len(raw_sales_rows)} rows in {t1-t0:.4f}s")
        
        print("2. Processing rows (JSON load + Map build)...")
        sales_map_by_id = {}
        sales_map_by_name = {}
        
        processed_count = 0
        error_count = 0
        
        for row in raw_sales_rows:
            try:
                # tuple: (issue_date, items_json)
                r_date = row[0]
                r_items = row[1]
                
                if isinstance(r_date, str):
                    try:
                        sale_date = date.fromisoformat(r_date)
                    except:
                        continue
                else:
                    sale_date = r_date

                items = json.loads(r_items) if isinstance(r_items, str) else r_items
                if not items: continue
                
                for item in items:
                    qty = float(item.get("quantity") or 0)
                    
                    # 1. Match by ID (Code)
                    code = item.get("code")
                    if code:
                        try:
                            code_int = int(code)
                            sales_map_by_id[code_int] = sales_map_by_id.get(code_int, 0) + qty
                        except:
                            pass

                    # 2. Match by Name
                    name = (item.get("name") or "").strip().upper()
                    if name:
                        sales_map_by_name[name] = sales_map_by_name.get(name, 0) + qty
                
                processed_count += 1
            except Exception as e:
                error_count += 1
                if error_count < 5:
                    print(f"   Error processing row: {e}")
        
        t2 = time.time()
        print(f"   Processed {processed_count} sales in {t2-t1:.4f}s")
        print(f"   Total Errors: {error_count}")
        print(f"   Map Sizes -> ID: {len(sales_map_by_id)}, Name: {len(sales_map_by_name)}")
        
        print(f"TOTAL LOGIC TIME: {t2-t0:.4f}s")

    except Exception as e:
        print(f"CRITICAL ERROR: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    import platform
    if platform.system() == 'Windows':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(debug_logic())
