import asyncio
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from app.modules.finance.dre_service import DREService
from datetime import date, timedelta
import os

DATABASE_URL = "postgresql+asyncpg://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
engine = create_async_engine(DATABASE_URL)
AsyncSessionLocal = async_sessionmaker(engine)

async def test_dre():
    async with AsyncSessionLocal() as session:
        # Test for Company 1 and 2
        for company_id in [1, 2]:
            today = date.today()
            seven_days_ago = today - timedelta(days=7)
            
            print(f"\n--- Testing Company {company_id} ---")
            dre = await DREService.get_dre(
                session, 
                company_id=company_id,
                start_date=seven_days_ago,
                end_date=today
            )
            print(f"Period: {dre.period_label}")
            print(f"Gross Revenue: {dre.gross_revenue}")
            print(f"Net Revenue: {dre.net_revenue}")
            print(f"Net Income: {dre.net_income}")

if __name__ == "__main__":
    asyncio.run(test_dre())
