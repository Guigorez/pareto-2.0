import asyncio
import os
import sys
from sqlalchemy import text

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../backend')))

from app.core.database import async_session_factory

async def main():
    print("--- CHECKING NOVOON SALES AND SALE ITEMS FOR UNMATCHED COSTS ---")
    async with async_session_factory() as session:
        # Check sales
        res = await session.execute(text("""
            SELECT count(*) FROM sales WHERE company_id = 2
        """))
        total_sales = res.scalar()
        print(f"Total sales in database for Novoon: {total_sales}")
        
        # Check sale_items with mismatch costs compared to cost_overrides
        res = await session.execute(text("""
            SELECT si.id, si.sale_id, si.code, si.name, si.cost, s.issue_date 
            FROM sale_items si
            JOIN sales s ON si.sale_id = s.id
            WHERE si.company_id = 2
            ORDER BY s.issue_date DESC, si.code
        """))
        items = res.fetchall()
        print(f"Total sale items in database for Novoon: {len(items)}")
        
        mismatch_count = 0
        from app.modules.inventory.cost_overrides import get_cost_for_sku
        for item in items:
            sku = (item.code or "").strip()
            registered_cost = get_cost_for_sku(sku, 0.0)
            db_cost = float(item.cost or 0.0)
            if registered_cost > 0 and abs(db_cost - registered_cost) > 0.01:
                print(f"  MISMATCH: Sale ID {item.sale_id} | SKU: {sku} | Name: {item.name} | DB Cost: {db_cost} | Override Cost: {registered_cost} | Date: {item.issue_date}")
                mismatch_count += 1
                
        print(f"\nFound {mismatch_count} cost mismatches in Novoon's sale items.")

if __name__ == "__main__":
    asyncio.run(main())
