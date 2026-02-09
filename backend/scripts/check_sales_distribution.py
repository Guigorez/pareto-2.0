
import sys
import os
import asyncio
from sqlalchemy import text
from datetime import date

# Add root to pythonpath
sys.path.append(os.path.join(os.path.dirname(__file__), '../'))

from app.core.database import get_async_session

async def run():
    print("Analisando distribuição anual das vendas no banco local...")
    async for session in get_async_session():
        query = text("""
            SELECT 
                strftime('%Y', issue_date) as year, 
                COUNT(*) as total,
                SUM(total_value) as revenue
            FROM sales 
            GROUP BY year 
            ORDER BY year
        """)
        result = await session.execute(query)
        rows = result.fetchall()
        
        print("\n| Ano | Qtd Pedidos | Faturamento Total |")
        print("| :--- | :--- | :--- |")
        for row in rows:
            print(f"| {row[0]} | {row[1]:,} | R$ {row[2]:,.2f} |")
            
        # Check current date range
        res_dates = await session.execute(text("SELECT MIN(issue_date), MAX(issue_date) FROM sales"))
        mind, maxd = res_dates.first()
        print(f"\nAmplitude do Cache: {mind} até {maxd}")
        break

if __name__ == "__main__":
    import asyncio
    if os.name == 'nt':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(run())
