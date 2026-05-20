import sys
from unittest.mock import MagicMock

# Mock polars and connectorx
sys.modules['polars'] = MagicMock()
sys.modules['connectorx'] = MagicMock()

import asyncio
import os

project_root = os.getcwd()
backend_path = os.path.join(project_root, "backend")
sys.path.append(backend_path)

from app.core.database import async_session_factory
from sqlalchemy.future import select
from app.modules.purchase.models import PurchaseItem
from app.modules.purchase.service import recalculate_order

async def main():
    async with async_session_factory() as session:
        # Get items 23 and 24
        res = await session.execute(
            select(PurchaseItem).where(PurchaseItem.id.in_([23, 24]))
        )
        items = res.scalars().all()
        
        print("=== Before Setting manually ===")
        for i in items:
            print(f"ID={i.id} | ipi_acre_cost={i.ipi_acre_cost}")
            i.ipi_acre_cost = 2.306537
            session.add(i)
        await session.commit()
        
        print("\n=== After Setting manually (committed) ===")
        res = await session.execute(
            select(PurchaseItem).where(PurchaseItem.id.in_([23, 24]))
        )
        for i in res.scalars().all():
            print(f"ID={i.id} | ipi_acre_cost={i.ipi_acre_cost}")
            
        print("\n=== Running Recalculation ===")
        await recalculate_order(session, 12)
        
        print("\n=== After Recalculation ===")
        res = await session.execute(
            select(PurchaseItem).where(PurchaseItem.id.in_([23, 24]))
        )
        for i in res.scalars().all():
            print(f"ID={i.id} | ipi_acre_cost={i.ipi_acre_cost}")

if __name__ == "__main__":
    asyncio.run(main())
