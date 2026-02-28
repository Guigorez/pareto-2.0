import asyncio
import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.db.session import SessionLocal
from app.modules.purchase.service import recalculate_order


async def run():
    async with SessionLocal() as db:
        await recalculate_order(db, 20)

        # Print the new values
        from sqlalchemy import text
        result = await db.execute(text("""
            SELECT product_name, markup, margin_contribution, margin_net, icms_acre_cost, pis_cofins_acre_cost, pis_cofins_shopee_cost, inland_freight_cost, difal_venda_cost, icms_venda_cost 
            FROM purchase_item 
            WHERE order_id=20
        """))
        print("NEW DB VALUES (PROFITS):")
        for row in result:
            print(f"Product: {row[0]}")
            print(f"  Markup: {row[1]:.4f}")
            print(f"  MC: {row[2]:.2f}")
            print(f"  MC NETO: {row[3]:.2f}")
            print(f"  ICMS ACRE: {row[4]:.2f}")
            print(f"  PIS/COFINS ACRE: {row[5]:.2f}")
            print(f"  PIS/COFINS Shopee: {row[6]:.2f}")
            print(f"  Frete Interno: {row[7]:.2f}")
            print(f"  DIFAL Venda: {row[8]:.2f}")
            print(f"  ICMS Venda: {row[9]:.2f}")

asyncio.run(run())
