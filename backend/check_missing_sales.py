import asyncio
from sqlalchemy import text
from app.core.database import async_session_factory
import sys

async def check_missing_sales():
    async with async_session_factory() as db:
        # Check sales for material_id 71 in the old JSON way
        mat_id = "71"
        query_old = text("""
            SELECT id
            FROM sales
            WHERE items LIKE :mat_pat1 OR items LIKE :mat_pat2
        """)
        res_old = await db.execute(query_old, {
            "mat_pat1": f'%\"code\": {mat_id},%',
            "mat_pat2": f'%\"code\":{mat_id},%'
        })
        old_sales = res_old.fetchall()
        print(f"Sales found for material 71 in OLD JSON format: {len(old_sales)}")
        
        query_new = text("""
            SELECT sale_id
            FROM sale_items
            WHERE code = :mat_id
        """)
        res_new = await db.execute(query_new, {"mat_id": mat_id})
        new_sales = res_new.fetchall()
        print(f"Sales found for material 71 in NEW sale_items table: {len(new_sales)}")
        
        # Check overall counts
        res_total_sales = await db.execute(text("SELECT COUNT(*) FROM sales;"))
        res_total_items = await db.execute(text("SELECT COUNT(*) FROM sale_items;"))
        print(f"\nTotal sales table rows: {res_total_sales.fetchone()[0]}")
        print(f"Total sale_items table rows: {res_total_items.fetchone()[0]}")

if __name__ == "__main__":
    asyncio.run(check_missing_sales())
