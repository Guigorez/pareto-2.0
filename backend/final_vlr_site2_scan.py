import asyncio
import os
import sys

# Add project root to path
sys.path.append(os.getcwd())

from app.core.database import get_async_session, read_erp_polars
from app.core.context import company_context
from sqlalchemy import text

async def main():
    print("[INIT] Scanning all tables for VLR_SITE2 or similar columns...")
    
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        
        try:
            # Check for column in any table
            print("[1/2] Searching for 'VLR_SITE2' column in INFORMATION_SCHEMA...")
            query_exact = "SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME = 'VLR_SITE2'"
            df_exact = read_erp_polars(query_exact)
            if not df_exact.is_empty():
                print(f"[FOUND] {df_exact}")
            else:
                print("[INFO] No column named exactly 'VLR_SITE2' found.")

            # Search for related names
            print("[2/2] Searching for columns with 'SITE' or 'TABELA' in their name...")
            query_fuzzy = "SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME LIKE '%SITE%' OR COLUMN_NAME LIKE '%TABELA%'"
            df_fuzzy = read_erp_polars(query_fuzzy)
            print("[RESULT] Related columns:")
            print(df_fuzzy)

        except Exception as e:
            print(f"[ERROR] Query failed: {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
