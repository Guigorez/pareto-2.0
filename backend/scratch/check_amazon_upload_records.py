import asyncio
import os
import sys
sys.path.append(os.getcwd())
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.finance.marketplace.models import MarketplaceSalesRecord

async def main():
    async for session in get_async_session():
        stmt = select(MarketplaceSalesRecord).where(
            MarketplaceSalesRecord.upload_id == 24,
            MarketplaceSalesRecord.order_id.in_(["701-6672851-8806641", "701-8394753-0625061", "46070", "46225", "42578", "42946"])
        )
        # Or just let's select records with order_id like '%46070%' or matching those orders
        stmt2 = select(MarketplaceSalesRecord).where(MarketplaceSalesRecord.upload_id == 24)
        res = await session.execute(stmt2)
        recs = list(res.scalars().all())
        print(f"Total records in upload 24: {len(recs)}")
        for r in recs[:20]:
            print(f"Order: {r.order_id} | Product: {r.product_name} | Frete: {r.frete} | Comissão: {r.comissoes}")

if __name__ == "__main__":
    asyncio.run(main())
