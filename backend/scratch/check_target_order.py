import asyncio
import os
import sys
sys.path.append(os.getcwd())
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.sales.models import Sale

async def main():
    target_id = "2602097U6797S3"
    async for session in get_async_session():
        stmt = select(Sale).where(Sale.marketplace_order_id == target_id)
        res = await session.execute(stmt)
        sales = list(res.scalars().all())
        print(f"Found {len(sales)} sales with marketplace_order_id = '{target_id}'")
        for s in sales:
            print(f"ID: {s.id} | ERP ID: {s.erp_order_id} | Channel: '{s.channel}' | Date: {s.issue_date} | Company ID: {s.company_id} | Status: {s.status}")

        # Let's also search with fuzzy/partial order ID or ERP order ID
        stmt_partial = select(Sale).where(Sale.marketplace_order_id.like(f"%{target_id}%"))
        res_partial = await session.execute(stmt_partial)
        sales_partial = list(res_partial.scalars().all())
        print(f"Found {len(sales_partial)} sales with partial marketplace_order_id like '%{target_id}%'")

        # Let's search by erp_order_id if we can find it
        stmt_erp = select(Sale).where(Sale.erp_order_id == target_id)
        res_erp = await session.execute(stmt_erp)
        sales_erp = list(res_erp.scalars().all())
        print(f"Found {len(sales_erp)} sales with erp_order_id = '{target_id}'")

        break

if __name__ == "__main__":
    asyncio.run(main())
