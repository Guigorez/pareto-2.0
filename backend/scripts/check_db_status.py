import sys
import os
import asyncio
from sqlalchemy import text
from datetime import date

# Add root to pythonpath
sys.path.append(os.path.join(os.path.dirname(__file__), '../../'))

from app.core.database import get_async_session

async def run():
    print("Verificando última data de venda...")
    async for session in get_async_session():
        result = await session.execute(text("SELECT MAX(issue_date), COUNT(*) FROM sales"))
        row = result.first()
        last_date = row[0]
        count = row[1]
        print(f"Total Vendas: {count}")
        print(f"Última Data: {last_date}")
        
        # Check current month total
        today = date.today()
        start_month = today.replace(day=1).strftime("%Y-%m-%d")
        
        res_month = await session.execute(text(f"SELECT SUM(total_value) FROM sales WHERE issue_date >= '{start_month}'"))
        val = res_month.scalar()
        print(f"Vendas Este Mês ({start_month}+): R$ {val}")
        break

if __name__ == "__main__":
    import asyncio
    if os.name == 'nt':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(run())
