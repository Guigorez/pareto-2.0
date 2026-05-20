import sys
from unittest.mock import MagicMock

# Mock polars and connectorx before any app import
sys.modules['polars'] = MagicMock()
sys.modules['connectorx'] = MagicMock()

import asyncio
import os

project_root = os.getcwd()
backend_path = os.path.join(project_root, "backend")
sys.path.append(backend_path)

from app.core.database import async_session_factory
from sqlalchemy.future import select
from app.modules.purchase.models import PurchaseItem, PurchaseOrder, ImportOperation

async def main():
    try:
        async with async_session_factory() as session:
            # Check operations
            res = await session.execute(select(ImportOperation))
            ops = res.scalars().all()
            print(f"Total Operations in Postgres: {len(ops)}")
            for op in ops:
                print(f"  OpID={op.id} | Name='{op.name}' | ExchangeRate={op.exchange_rate} | Freight={op.freight_value}")
                
            # Check items
            res_items = await session.execute(select(PurchaseItem))
            items = res_items.scalars().all()
            print(f"Total Purchase Items: {len(items)}")
            for item in items[:15]:
                print(f"  Item={item.id} | Name='{item.product_name}' | Qty={item.quantity} | FOB={item.unit_fob} | OrderID={item.order_id} | OpTotalCost={item.final_total_cost}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(main())
