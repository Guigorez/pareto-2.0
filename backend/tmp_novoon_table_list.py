import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Listing all tables in AmbarNovoOn...")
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
            
            cursor.execute("SELECT name FROM sys.tables ORDER BY name")
            tables = [r['name'] for r in cursor.fetchall()]
            print(f"Total tables: {len(tables)}")
            # Filter for pricing or materials
            relevant = [t for t in tables if any(kw in t.upper() for kw in ['PRECO', 'SITE', 'MUL', 'TABELA', 'ECOM', 'MAT'])]
            print(f"Relevant tables: {relevant}")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
