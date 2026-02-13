import sys
import os
import asyncio
import json
from datetime import date, timedelta
from typing import List
from sqlmodel import Session, select
from sqlalchemy import text
from fastapi import Depends

# Add backend directory to path
sys.path.append(os.getcwd())

from app.core.config import settings
from app.core.database import get_session
from app.modules.inventory.models import Inventory
from app.modules.inventory.schemas import InventoryItem
from app.modules.sales.analytics_service import AnalyticsService

def debug_inventory_endpoint():
    print("\n--- DEBUGGING INVENTORY ENDPOINT ---")
    
    # 1. Get Session
    try:
        session_gen = get_session()
        session = next(session_gen)
        print("Session obtained.")
    except Exception as e:
        print(f"Error getting session: {e}")
        return

    try:
        limit = 500
        print(f"Executing query with limit={limit}...")
        
        # Copied logic from router.py
        query = select(Inventory).where(Inventory.quantity > 0).order_by(Inventory.quantity.desc()).limit(limit)
        results = session.exec(query).all()
        print(f"Fetched {len(results)} inventory items.")
        
        end_date = date.today()
        start_date = end_date - timedelta(days=30)
        
        print("Fetching raw sales data...")
        raw_sales_rows = AnalyticsService.get_raw_sales_data(session, start_date, end_date)
        print(f"Fetched {len(raw_sales_rows)} sales rows.")
        
        sales_map_by_id = {}
        sales_map_by_name = {}
        trend_map_by_id = {}
        trend_map_by_name = {}
        
        print("Processing sales rows...")
        for row in raw_sales_rows:
            try:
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
                    
                    code = item.get("code")
                    if code:
                        try:
                            code_int = int(code)
                            sales_map_by_id[code_int] = sales_map_by_id.get(code_int, 0) + qty
                            
                            if code_int not in trend_map_by_id:
                                trend_map_by_id[code_int] = {}
                            trend_map_by_id[code_int][sale_date] = trend_map_by_id[code_int].get(sale_date, 0) + qty
                        except:
                            pass

                    name = (item.get("name") or "").strip().upper()
                    if name:
                        sales_map_by_name[name] = sales_map_by_name.get(name, 0) + qty
                        
                        if name not in trend_map_by_name:
                            trend_map_by_name[name] = {}
                        trend_map_by_name[name][sale_date] = trend_map_by_name[name].get(sale_date, 0) + qty
            except Exception as e:
                # print(f"Row error: {e}")
                continue

        print("Building response list...")
        date_range = [start_date + timedelta(days=x) for x in range((end_date - start_date).days + 1)]
        inventory_items = []
        
        for item in results:
            sales_qty = 0
            product_trend_map = {}

            if item.material_id in sales_map_by_id:
                sales_qty = sales_map_by_id[item.material_id]
                product_trend_map = trend_map_by_id.get(item.material_id, {})
            else:
                product_name_key = (item.product_name or "").strip().upper()
                sales_qty = sales_map_by_name.get(product_name_key, 0)
                product_trend_map = trend_map_by_name.get(product_name_key, {})
            
            trend_list = []
            for d in date_range:
                trend_list.append(product_trend_map.get(d, 0.0))
            
            # THIS IS WHERE IT MIGHT FAIL (Validation)
            inv_item = InventoryItem(
                material_id=item.material_id,
                product_name=item.product_name,
                sku=item.sku,
                barcode=item.barcode,
                quantity=item.quantity,
                reserved=item.reserved,
                cost_price=item.cost_price,
                sales_period=sales_qty, 
                trend=trend_list         
            )
            inventory_items.append(inv_item)
            
        print(f"Successfully built {len(inventory_items)} items.")
        print("Success!")

    except Exception as e:
        print("\n!!! CRITICAL ERROR !!!")
        import traceback
        with open("error_log.txt", "w", encoding="utf-8") as f:
            f.write(traceback.format_exc())
        traceback.print_exc()

if __name__ == "__main__":
    debug_inventory_endpoint()
