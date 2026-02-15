import asyncio
from app.core.database import async_session_factory
from app.modules.purchase.models import PurchaseItem
from sqlalchemy import select

async def check_item_costs():
    async with async_session_factory() as db:
        stmt = select(PurchaseItem).limit(10)
        res = await db.execute(stmt)
        items = res.scalars().all()
        for i in items:
            print(f"Item: {i.product_name} | FCA: {i.fca_cost} | EXTRA: {i.extra_cost} | TTL_EXT: {i.total_extra_cost} | TAX_DI: {i.di_taxes_value}")

if __name__ == "__main__":
    asyncio.run(check_item_costs())
