import asyncio
import os
from sqlalchemy import text
from app.core.database import async_session_factory as SessionLocal

async def check_nulls():
    async with SessionLocal() as session:
        # Check purchase_item
        print("--- Checking purchase_item ---")
        stmt_items = text("""
            SELECT id, product_name, quantity, ncm_code, order_id 
            FROM purchase_item 
            WHERE (product_name IS NULL OR quantity IS NULL OR ncm_code IS NULL)
            AND order_id IN (SELECT id FROM purchase_order WHERE operation_id = 7)
        """)
        result = await session.execute(stmt_items)
        rows = result.fetchall()
        if not rows:
            print("No nulls found in required fields of purchase_item for op 7.")
        for row in rows:
            print(f"Item ID {row[0]}: Name={row[1]}, Qty={row[2]}, NCM={row[3]}, Order={row[4]}")

        # Check purchase_item_variant
        print("\n--- Checking purchase_item_variant ---")
        stmt_variants = text("""
            SELECT id, voltage, quantity, item_id 
            FROM purchase_item_variant 
            WHERE (voltage IS NULL OR quantity IS NULL)
            AND item_id IN (
                SELECT id FROM purchase_item WHERE order_id IN (
                    SELECT id FROM purchase_order WHERE operation_id = 7
                )
            )
        """)
        result = await session.execute(stmt_variants)
        rows = result.fetchall()
        if not rows:
            print("No nulls found in required fields of purchase_item_variant for op 7.")
        for row in rows:
            print(f"Variant ID {row[0]}: Voltage={row[1]}, Qty={row[2]}, Item={row[3]}")

        # Check for items without variants if voltage_mode is dual
        print("\n--- Checking items with dual mode but no variants ---")
        stmt_dual = text("""
            SELECT id, product_name 
            FROM purchase_item 
            WHERE voltage_mode = 'dual'
            AND id NOT IN (SELECT item_id FROM purchase_item_variant)
            AND order_id IN (SELECT id FROM purchase_order WHERE operation_id = 7)
        """)
        result = await session.execute(stmt_dual)
        rows = result.fetchall()
        for row in rows:
            print(f"Dual-mode Item ID {row[0]} ('{row[1]}') has NO variants.")

if __name__ == "__main__":
    # Set search path to guigorez
    os.environ["DATABASE_URL"] = "postgresql+asyncpg://neondb_owner:npg_u1v4IAtGkUen@ep-shiny-feather-a5x882u0-pooler.us-east-2.aws.neon.tech/neondb?ssl=require"
    
    async def run():
        async with SessionLocal() as session:
            await session.execute(text("SET search_path TO guigorez, public"))
            await check_nulls()
    
    asyncio.run(run())
