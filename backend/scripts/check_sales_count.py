import sys
import os
import asyncio
from sqlalchemy import text

# Add root to pythonpath
sys.path.append(os.path.join(os.path.dirname(__file__), '../../'))

from app.core.database import get_async_session

async def run():
    print("Verificando contagem de dados locais...")
    async for db in get_async_session():
        try:
            res_sales = await db.execute(text("SELECT COUNT(*) FROM sales"))
            count_sales = res_sales.scalar()
            
            res_daily = await db.execute(text("SELECT COUNT(*) FROM daily_summary"))
            count_daily = res_daily.scalar()
            
            print(f"Sales Table: {count_sales} rows")
            print(f"DailySummary Table: {count_daily} rows")
        except Exception as e:
            print(f"Erro: {e}")
        break

if __name__ == "__main__":
    if os.name == 'nt':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(run())
