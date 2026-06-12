import asyncio
import os
import sys

# Add backend directory to sys.path
sys.path.append(os.path.join(os.path.dirname(__file__), 'backend'))

from backend.app.core.database import async_session_factory
from backend.app.modules.purchase.service import recalculate_order
from sqlalchemy.future import select
from backend.app.modules.purchase.models import PurchaseOrder

async def run():
    async with async_session_factory() as db:
        result = await db.execute(select(PurchaseOrder))
        orders = result.scalars().all()
        print(f"Found {len(orders)} orders to recalculate.")
        
        for order in orders:
            print(f"Recalculating order {order.id}...")
            await recalculate_order(db, order.id)
        
        await db.commit()
        print("Recalculation complete.")

if __name__ == "__main__":
    asyncio.run(run())
