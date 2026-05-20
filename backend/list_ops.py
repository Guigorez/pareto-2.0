import asyncio
import os
import sys
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import select

# Add the backend directory to sys.path
sys.path.append(os.path.abspath(r'C:\Users\MatheusSampaio\Documents\Pareto 2.0\backend'))

from app.core.config import settings
from app.modules.purchase.models import ImportOperation

async def list_ops():
    db_url = settings.DATABASE_URL
    if "?" in db_url: db_url = db_url.split("?")[0]
    if db_url.startswith("postgresql://"):
        db_url = db_url.replace("postgresql://", "postgresql+asyncpg://")
    
    engine = create_async_engine(db_url)
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    
    async with async_session() as db:
        stmt = select(ImportOperation)
        result = await db.execute(stmt)
        ops = result.scalars().all()
        for op in ops:
            print(f"ID: {op.id}, Name: {op.name}, CompanyID: {op.company_id}")
    
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(list_ops())
