import asyncio
import os
import sys
import sqlite3
from datetime import date

# Add current dir to path
sys.path.append(os.getcwd())

from app.core.context import company_context
from app.core.sync_engine import sync_sales_range

async def trigger_full_resync_2026():
    # 1. Fetch company data
    db_path = "pareto_app.db"
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.execute("SELECT * FROM companies WHERE name = 'Novoon'")
    cols = [column[0] for column in cur.description]
    row = cur.fetchone()
    conn.close()
    
    if not row:
        print("Company Novoon not found.")
        return
        
    company_data = dict(zip(cols, row))
    company_id = company_data["id"]
    
    # 2. Set Context
    token = company_context.set(company_data)
    
    # 3. Trigger Sync for 2026
    print(f"--- Triggering Sync for {company_data['name']} (#2) ---")
    start_date = date(2026, 1, 1)
    end_date = date(2026, 3, 31)
    
    try:
        await sync_sales_range(company_id, start_date, end_date)
        print("Sync complete.")
    except Exception as e:
        print(f"Error during sync: {e}")
    finally:
        company_context.reset(token)

if __name__ == "__main__":
    asyncio.run(trigger_full_resync_2026())
