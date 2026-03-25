import asyncio
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), 'backend')))

from app.core.database import async_session_factory
from app.modules.inventory.models import Inventory
from app.modules.sales.models import Sale, SaleItem
from sqlalchemy import select

async def main():
    async with async_session_factory() as session:
        items = (await session.execute(select(Inventory).where(Inventory.product_name.ilike('%Novoon Air Fryer 2L%')))).scalars().all()
        print("Found items:", [(i.id, i.sku, i.material_id, i.product_name) for i in items])

        if items:
            for item in items:
                sku = item.sku
                material_id = item.material_id
                search_code = str(sku) if sku else str(material_id)
                print(f"Checking sales for code: {search_code}")
                
                # Check if SaleItem has the code
                sale_items = (await session.execute(select(SaleItem).where(SaleItem.code == search_code))).scalars().all()
                print(f"Found {len(sale_items)} sale_items with code {search_code}")
                
                # Check sales natively
                sales = (await session.execute(select(Sale).where(Sale.items.like(f'%{search_code}%')))).scalars().all()
                print(f"Found {len(sales)} sales raw with code {search_code}")
                
                for sale in sales[:3]:
                    print(f"Sale ID {sale.id} Date {sale.issue_date} Items: {sale.items[:200]}")

if __name__ == '__main__':
    asyncio.run(main())
