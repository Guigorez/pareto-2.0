import sys
import os
import asyncio
from datetime import date

# Add root to pythonpath
sys.path.append(os.path.join(os.path.dirname(__file__), '../../'))

from app.core.database import get_async_session
from app.core.sync_engine import _update_daily_summary

async def run():
    print("Iniciando populacao de DailySummary...")
    async for db in get_async_session():
        try:
            # Update entire history
            start_date = date(2022, 1, 1)
            end_date = date(2030, 12, 31)
            
            print(f"Agregando vendas de {start_date} a {end_date}...")
            await _update_daily_summary(db, start_date, end_date)
            await db.commit()
            print("Sucesso! DailySummary atualizado.")
        except Exception as e:
            print(f"Erro: {e}")
            await db.rollback()
        break

if __name__ == "__main__":
    if os.name == 'nt':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(run())
