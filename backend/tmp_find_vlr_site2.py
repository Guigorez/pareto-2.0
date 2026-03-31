import asyncio
import os
import sys
from sqlalchemy import text

# Add the backend directory to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))

from app.core.database import get_async_session, read_erp_polars
from app.core.context import company_context

async def main():
    print("[HUNT] Starting VLR_SITE2 search...")
    async for db in get_async_session():
        # Get company credentials (ID 2 for Pareto/Novoon typically)
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        
        token = company_context.set(company)
        try:
            # 1. Search columns exactly named VLR_SITE2
            print("[HUNT] Searching for exact column name 'VLR_SITE2'...")
            query_exact = """
                SELECT t.name AS table_name, c.name AS column_name, s.name AS schema_name
                FROM sys.tables AS t
                INNER JOIN sys.columns AS c ON t.object_id = c.object_id
                INNER JOIN sys.schemas AS s ON t.schema_id = s.schema_id
                WHERE c.name = 'VLR_SITE2'
            """
            df_exact = read_erp_polars(query_exact)
            if not df_exact.is_empty():
                print("FOUND EXACT MATCHES:")
                print(df_exact)
            else:
                print("No exact matches for 'VLR_SITE2'.")

            # 2. Search for columns LIKELY to be the one in the screenshot
            print("[HUNT] Searching for columns like 'VLR_SITE%'...")
            query_fuzzy = """
                SELECT DISTINCT t.name AS table_name, s.name AS schema_name
                FROM sys.tables AS t
                INNER JOIN sys.columns AS c ON t.object_id = c.object_id
                INNER JOIN sys.schemas AS s ON t.schema_id = s.schema_id
                WHERE c.name LIKE 'VLR_SITE%'
            """
            df_fuzzy = read_erp_polars(query_fuzzy)
            if not df_fuzzy.is_empty():
                print("CANDIDATE TABLES:")
                print(df_fuzzy)
                
                # For each candidate table, let's see if SKU 5000/5001 is there
                for row in df_fuzzy.to_dicts():
                    t_name = row['table_name']
                    s_name = row['schema_name']
                    print(f"[VERIFY] Checking data in {s_name}.{t_name} for SKUs 5000/5001...")
                    # Try common SKU column names: SKU, COD_PRODUTO, CODID, COD_INTERNO
                    check_query = f"SELECT TOP 5 * FROM {s_name}.[{t_name}]"
                    try:
                        sample = read_erp_polars(check_query)
                        print(f"Sample from {t_name}:")
                        print(sample.columns)
                    except Exception as e:
                        print(f"Error reading {t_name}: {e}")

        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
