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

async def main():
    async with async_session_factory() as session:
        res = await session.execute(
            select(PurchaseItem).where(PurchaseItem.order_id.in_([12, 16]))
        )
        items = res.scalars().all()
        print("=== Postgres PurchaseItem IPI fields ===")
        for i in items:
            print(f"ID={i.id} | Name='{i.product_name}' | Qty={i.quantity} | ipi_value={i.ipi_value} | ipi_acre_cost={i.ipi_acre_cost}")

if __name__ == "__main__":
    asyncio.run(main())
