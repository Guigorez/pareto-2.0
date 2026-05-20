import asyncio
import os
import sys
import json
from datetime import date
from sqlalchemy import text

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../backend')))

from app.core.database import async_session_factory
from app.modules.inventory.cost_overrides import get_cost_for_sku

async def main():
    print("--- UPDATING EVANS COSTS IN POSTGRES DB ---")
    
    # Target EVANS product mappings
    evans_costs = {
        "107001": 879.01,  # CORTADORA DE GRAMA EVANS - PE21N170S
        "107002": 970.65,  # CORTADORA DE GRAMA EVANS - PE21N170RH
        "107003": 277.26,  # BOMBA PRESSURIZADA EVANS - BP200W-A
        "107004": 353.77,  # BOMBA PRESSURIZADORA EVANS - BP400W-A
        "107005": 252.78,  # BOMBA D'ÁGUA EVANS - BP1ME025
    }
    
    async with async_session_factory() as session:
        # 1. Update inventory table
        print("\nStep 1: Updating inventory table...")
        for sku, cost in evans_costs.items():
            res = await session.execute(
                text("""
                    UPDATE inventory 
                    SET cost_price = :cost
                    WHERE company_id = 1 AND TRIM(sku) = :sku
                    RETURNING product_name
                """),
                {"cost": cost, "sku": sku}
            )
            updated_rows = res.fetchall()
            if updated_rows:
                for row in updated_rows:
                    print(f"  Updated inventory: {row[0]} (SKU: {sku}) -> R$ {cost}")
            else:
                print(f"  WARNING: SKU {sku} not found in inventory for company_id = 1")
                
        # 2. Update sale_items table
        print("\nStep 2: Updating sale_items table...")
        affected_sale_ids = set()
        for sku, cost in evans_costs.items():
            res = await session.execute(
                text("""
                    UPDATE sale_items
                    SET cost = :cost
                    WHERE company_id = 1 AND TRIM(code) = :sku
                    RETURNING sale_id
                """),
                {"cost": cost, "sku": sku}
            )
            rows = res.fetchall()
            if rows:
                print(f"  Updated {len(rows)} sale items for SKU {sku} to cost R$ {cost}")
                for row in rows:
                    affected_sale_ids.add(row[0])
            else:
                print(f"  No sale items found for SKU {sku}")
                
        # 3. Update sales total_cost and items JSON
        if affected_sale_ids:
            print(f"\nStep 3: Updating parent sales table for {len(affected_sale_ids)} affected sales...")
            affected_dates = set()
            for sale_id in affected_sale_ids:
                # Fetch all sale_items for this sale
                items_res = await session.execute(
                    text("""
                        SELECT code, name, quantity, price, cost 
                        FROM sale_items 
                        WHERE sale_id = :sale_id
                    """),
                    {"sale_id": sale_id}
                )
                items = items_res.fetchall()
                
                # Calculate total cost and build JSON structure
                new_total_cost = 0.0
                items_list = []
                for item in items:
                    sku = (item.code or "").strip()
                    qty = float(item.quantity or 0)
                    price = float(item.price or 0)
                    cost = float(item.cost or 0)
                    
                    new_total_cost += qty * cost
                    items_list.append({
                        "code": sku,
                        "name": item.name,
                        "quantity": qty,
                        "price": price,
                        "cost": cost
                    })
                
                # Update sales record
                res = await session.execute(
                    text("""
                        UPDATE sales 
                        SET total_cost = :total_cost, items = :items_json
                        WHERE id = :sale_id
                        RETURNING issue_date, erp_order_id
                    """),
                    {
                        "total_cost": new_total_cost,
                        "items_json": json.dumps(items_list),
                        "sale_id": sale_id
                    }
                )
                sale_info = res.fetchone()
                if sale_info:
                    issue_date, erp_order_id = sale_info
                    print(f"  Updated sale ID {sale_id} (ERP Order: {erp_order_id}, Date: {issue_date}) -> New Total Cost: R$ {new_total_cost:.2f}")
                    if issue_date:
                        affected_dates.add(issue_date)
            
            # 4. Update daily summaries
            if affected_dates:
                print(f"\nStep 4: Recalculating daily summaries for {len(affected_dates)} affected dates...")
                min_date = min(affected_dates)
                max_date = max(affected_dates)
                
                # We can reuse the sync_engine's _update_daily_summary logic
                # Let's import it
                from app.core.sync_engine import _update_daily_summary
                await _update_daily_summary(session, min_date, max_date, company_id=1)
                print(f"  Recalculated daily summaries from {min_date} to {max_date}")
                
        else:
            print("\nStep 3 & 4: No sales were affected by these overrides, skipping sales/daily_summary updates.")
            
        await session.commit()
        print("\nAll changes committed successfully!")

if __name__ == "__main__":
    asyncio.run(main())
