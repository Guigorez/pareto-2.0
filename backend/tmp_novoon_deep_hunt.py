import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    target_val = 390.5
    print(f"[DEEP HUNT] Searching for {target_val} in ALL relevant Novoon tables...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            conn = pymssql.connect(
                server=company["erp_server"],
                user=company["erp_user"],
                password=company["erp_password"],
                database=company["erp_database"],
                login_timeout=15,
                timeout=60,
            )
            cursor = conn.cursor(as_dict=True)
            
            # 1. Get ALL tables with relevant names
            query = "SELECT name FROM sys.tables WHERE name LIKE '%ECOM%' OR name LIKE '%PRECO%' OR name LIKE '%MAT%' OR name LIKE '%SITE%'"
            cursor.execute(query)
            tables = [r['name'] for r in cursor.fetchall()]
            print(f"Scanning {len(tables)} tables...")
            
            for t in tables:
                try:
                    # Find all numeric columns in this table
                    cursor.execute(f"SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('dbo.{t}') AND system_type_id IN (106, 108, 62, 59, 60, 122)")
                    num_cols = [r['name'] for r in cursor.fetchall()]
                    if not num_cols: continue
                    
                    # Search specifically for the value
                    where_clause = " OR ".join([f"ABS(CAST({c} AS FLOAT) - {target_val}) < 0.01" for c in num_cols])
                    cursor.execute(f"SELECT TOP 5 * FROM dbo.{t} WHERE {where_clause}")
                    matches = cursor.fetchall()
                    if matches:
                        print(f"!!! MATCH FOUND IN {t} !!!")
                        for r in matches:
                            print(r)
                except:
                    continue

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
