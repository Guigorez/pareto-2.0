import sys
import os
import asyncio
import time
from datetime import date, timedelta
from sqlalchemy import text
from app.core.config import settings
from app.core.database import get_async_session

# Add backend directory to sys.path
sys.path.append(os.getcwd())

async def profile():
    async for session in get_async_session():
        try:
            print("\n--- PERFORMANCE CHECK ---")
            
            end_date = date.today()
            start_date = end_date - timedelta(days=30)
            
            print(f"Querying sales from {start_date} to {end_date}")
            
            start_time = time.time()
            result = await session.execute(text(f"SELECT COUNT(*) FROM sales WHERE issue_date >= '{start_date}' AND issue_date <= '{end_date}'"))
            count = result.scalar()
            print(f"Total Sales in Period: {count}")
            print(f"Query Time: {time.time() - start_time:.4f}s")
            
            if count > 0:
                print("\n--- SAMPLE ITEM SIZE ---")
                res = await session.execute(text("SELECT items FROM sales LIMIT 1"))
                item_blob = res.scalar()
                print(f"Blob Size: {len(str(item_blob))} chars")

        except Exception as e:
            print(f"Error: {e}")
        break

if __name__ == "__main__":
    import platform
    if platform.system() == 'Windows':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(profile())
