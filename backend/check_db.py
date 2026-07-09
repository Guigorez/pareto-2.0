import asyncio
from app.db.session import SessionLocal
from app.modules.purchase.models import PurchaseItem
from sqlalchemy import select

async def main():
    async with SessionLocal() as db:
        res = await db.execute(select(PurchaseItem).order_by(PurchaseItem.id.desc()).limit(10))
        items = res.scalars().all()
        for item in items:
            print(f"ID: {item.id}, Name: {item.product_name}, SKU_127: {item.sku_127v}, SKU_220: {item.sku_220v}, SKU_OLD: {item.product_sku}")

asyncio.run(main())
