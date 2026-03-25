import asyncio
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), 'backend')))

from app.core.database import async_session_factory
from app.modules.inventory.models import Inventory
from sqlalchemy import select

async def main():
    async with async_session_factory() as session:
        # Filtra apenas por "novoon" (case insensitive) e cost_price zerado
        query = select(Inventory).where(
            Inventory.product_name.ilike('%novoon%'),
            Inventory.cost_price == 0
        ).order_by(Inventory.product_name)
        
        items = (await session.execute(query)).scalars().all()
        
        print(f"Total de produtos Novoon com CMV zerado: {len(items)}")
        for i in items:
            print(f"- {i.product_name} (ID: {i.material_id}, SKU: {i.sku.strip() if i.sku else 'N/A'})")

if __name__ == '__main__':
    asyncio.run(main())
