import asyncio
import os
import sys

project_root = os.getcwd()
backend_path = os.path.join(project_root, "backend")
sys.path.append(backend_path)

from app.core.database import async_session_factory
from sqlalchemy.future import select
from app.modules.purchase.models import PurchaseItem, PurchaseOrder, ImportOperation

async def main():
    async with async_session_factory() as session:
        # Let's list the first 5 import operations
        res = await session.execute(select(ImportOperation).limit(5))
        ops = res.scalars().all()
        print("=== Operations ===")
        for op in ops:
            print(f"ID={op.id} | Name='{op.name}' | Calculation Mode={op.calculation_mode} | Freight={op.freight_value}")
        
        # Let's list some purchase items
        res_items = await session.execute(select(PurchaseItem).limit(10))
        items = res_items.scalars().all()
        print("\n=== Items ===")
        for item in items:
            print(f"ID={item.id} | Name='{item.product_name}' | Qty={item.quantity} | FOB={item.unit_fob} | Order ID={item.order_id}")

if __name__ == "__main__":
    asyncio.run(main())
