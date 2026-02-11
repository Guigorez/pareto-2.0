import asyncio
import os
import sys
from datetime import date, timedelta

# Add parent directory to path so we can import app
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.sync_engine import sync_sales_from_erp

async def run_bulk_sync(days=30):
    print(f"Starting bulk sync for the last {days} days...")
    today = date.today()
    
    for i in range(days):
        target_date = today - timedelta(days=i)
        print(f"Syncing {target_date}...")
        try:
            # Using 'full' sync for each day to ensure we get all data
            await sync_sales_from_erp(sync_type="full", target_date=target_date)
        except Exception as e:
            print(f"Error syncing {target_date}: {e}")
            
    print("Bulk sync complete!")

if __name__ == "__main__":
    asyncio.run(run_bulk_sync(30))
