import asyncio
import os
import sys
sys.path.append(os.getcwd())
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.sales.models import Sale

async def main():
    async for session in get_async_session():
        # Query Magalu sales
        stmt = select(Sale).where(Sale.channel.like("%MAGALU%"))
        res = await session.execute(stmt)
        sales = list(res.scalars().all())
        print(f"Total Magalu sales: {len(sales)}")
        filled = [s for s in sales if s.marketplace_order_id]
        print(f"Magalu sales with marketplace_order_id: {len(filled)}")
        for s in filled[:10]:
            print(f"ID: {s.id} | ERP ID: {s.erp_order_id} | Ext ID: {s.marketplace_order_id} | Date: {s.issue_date}")
        break

if __name__ == "__main__":
    asyncio.run(main())
