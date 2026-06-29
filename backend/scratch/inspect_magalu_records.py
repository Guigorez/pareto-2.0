import asyncio
import os
import sys
sys.path.append(os.getcwd())
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.finance.marketplace.models import MarketplaceSalesRecord

async def main():
    async for session in get_async_session():
        stmt = select(MarketplaceSalesRecord).where(MarketplaceSalesRecord.upload_id == 40).limit(5)
        res = await session.execute(stmt)
        records = list(res.scalars().all())
        for r in records:
            print(f"ID: {r.id} | Order ID: {r.order_id} | Product: {r.product_name} | SKU: {r.sku} | Value: {r.faturamento} | Month: {r.mes} | Year: {r.ano}")
        break

if __name__ == "__main__":
    asyncio.run(main())
