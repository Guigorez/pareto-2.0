import asyncio
import os
import sys

# Add project root to path
sys.path.append(os.getcwd())

from app.core.database import get_async_session, read_erp_polars
from app.core.context import company_context
from sqlalchemy import text

async def main():
    print("[INIT] Checking for column VLR_SITE2 in dbo.MATERIAIS...")
    
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        
        try:
            # First, check if column exists
            query_schema = """
                SELECT COLUMN_NAME 
                FROM INFORMATION_SCHEMA.COLUMNS 
                WHERE TABLE_NAME = 'MATERIAIS' AND COLUMN_NAME = 'VLR_SITE2'
            """
            df_schema = read_erp_polars(query_schema)
            if df_schema.is_empty():
                print("[WARN] Column 'VLR_SITE2' NOT found in dbo.MATERIAIS.")
                
                # Broad schema search
                print("[INFO] Searching for any column containing 'SITE' in MATERIAIS...")
                query_broad = """
                    SELECT COLUMN_NAME 
                    FROM INFORMATION_SCHEMA.COLUMNS 
                    WHERE TABLE_NAME = 'MATERIAIS' AND COLUMN_NAME LIKE '%SITE%'
                """
                df_broad = read_erp_polars(query_broad)
                print(df_broad)
            else:
                print("[OK] Column 'VLR_SITE2' exists. Querying values for 416, 417...")
                query_vals = """
                    SELECT CODID, DESCRICAO, VLR_SITE2, VLR_SITE 
                    FROM dbo.MATERIAIS 
                    WHERE CODID IN (416, 417)
                """
                df_vals = read_erp_polars(query_vals)
                print("[RESULT] Values Found:")
                print(df_vals)

        except Exception as e:
            print(f"[ERROR] ERP Query failed: {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
