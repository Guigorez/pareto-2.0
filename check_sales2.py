import asyncio
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), 'backend')))

from app.core.database import async_session_factory
from app.modules.sales.models import Sale, SaleItem
from sqlalchemy import select

async def main():
    async with async_session_factory() as session:
        # Check sales natively
        sales = (await session.execute(select(Sale).where(Sale.items.ilike('%Air Fryer%')))).scalars().all()
        print(f"Found {len(sales)} sales raw with name matching Air Fryer")
        
        for sale in sales[:10]:
            print(f"Sale ID {sale.id} Date {sale.issue_date} Items: {sale.items[:300]}")
            
        sale_items = (await session.execute(select(SaleItem).where(SaleItem.name.ilike('%Air Fryer%')))).scalars().all()
        print(f"Found {len(sale_items)} sale_items matching Air Fryer")
        
        counts = {}
        for item in sale_items:
            counts[item.code] = counts.get(item.code, 0) + 1
        print("Unique codes in sale_items:", counts)

if __name__ == '__main__':
    asyncio.run(main())
