import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    output_file = "all_erp_tables.txt"
    print(f"[FETCH] Listing all tables to {output_file}...")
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
                timeout=120, # Long timeout for table listing
            )
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sys.tables ORDER BY name")
            tables = cursor.fetchall()
            
            with open(output_file, "w") as f:
                for t in tables:
                    f.write(f"{t[0]}\n")
            
            print(f"SUCCESS: {len(tables)} tables listed in {output_file}")
            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
