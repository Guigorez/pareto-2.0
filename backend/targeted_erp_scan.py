import asyncio
from app.core.database import get_async_session, read_erp_polars
from app.core.context import company_context
from sqlalchemy import text
import polars as pl

async def fuzzy_search():
    async for db in get_async_session():
        # Using company ID 2 (Novoon)
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        
        token = company_context.set(company)
        try:
            print("[SCHEMA] Searching for tables with VLR_SITE1/VLR_SITE2 matching user image...")
            # Search for table that contains VLR_SITE2 AND VLR_SITE1
            query = """
            SELECT DISTINCT TABLE_NAME 
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE COLUMN_NAME IN ('VLR_SITE1', 'VLR_SITE2')
            GROUP BY TABLE_NAME
            HAVING COUNT(DISTINCT COLUMN_NAME) = 2
            """
            tables_df = read_erp_polars(query)
            print(f"[INFO] Found tables: {tables_df}")
            
            if not tables_df.is_empty():
                for table in tables_df["TABLE_NAME"]:
                    print(f"\n[SCAN] Checking table: {table}")
                    # Get columns list
                    cols_df = read_erp_polars(f"SELECT TOP 0 * FROM {table}")
                    print(f"[COLS] {cols_df.columns}")
                    
                    # Search for our 12L Air Fryer (ID 416, 417)
                    # We'll try variations: material_id, codid, sku
                    data_query = f"SELECT TOP 5 * FROM {table} WHERE CODID IN (416, 417) OR SKU IN ('5000', '5001') OR COD_INTERNO IN ('416', '417')"
                    try:
                        data_df = read_erp_polars(data_query)
                        if not data_df.is_empty():
                            print(f"[DATA] Found matches in {table}:")
                            print(data_df)
                        else:
                            print(f"[INFO] No ID 416/417 data in {table}")
                    except Exception as e:
                        print(f"[ERR] Querying {table} data failed: {e}")
            else:
                print("[WARN] No tables found with both VLR_SITE1 and VLR_SITE2.")

        except Exception as e:
            print(f"[CRITICAL] Error: {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(fuzzy_search())
