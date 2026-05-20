import asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
import os
import sys

# Add backend to path
sys.path.append('backend')
from app.core.config import settings
from app.modules.purchase.models import PurchaseItem, PurchaseOrder, ImportOperation

async def main():
    db_url = str(settings.DATABASE_URL)
    if db_url.startswith("postgresql://"):
        db_url = db_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    # Remove sslmode=require as asyncpg doesn't like it in the URL
    if "?sslmode=require" in db_url:
        db_url = db_url.replace("?sslmode=require", "")
    elif "&sslmode=require" in db_url:
        db_url = db_url.replace("&sslmode=require", "")
    engine = create_async_engine(db_url)
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with async_session() as db:
        # Get items with company_id=1
        stmt = select(PurchaseItem).where(PurchaseItem.company_id == 1)
        result = await db.execute(stmt)
        items = result.scalars().all()
        
        for item in items:
            if item.order_id:
                # Find correct company_id
                stmt2 = select(ImportOperation.company_id).select_from(PurchaseOrder).join(ImportOperation).where(PurchaseOrder.id == item.order_id)
                res = await db.execute(stmt2)
                correct_id = res.scalar_one_or_none()
                if correct_id and correct_id != 1:
                    item.company_id = correct_id
                    print(f'Fixed item {item.id} to company {correct_id}')
        await db.commit()

if __name__ == "__main__":
    asyncio.run(main())
