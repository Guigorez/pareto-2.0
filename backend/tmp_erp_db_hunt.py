import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Searching for 'Luminaria' and listing databases...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            conn = pymssql.connect(
                server=company["erp_server"],
                user=company["erp_user"],
                password=company["erp_password"],
                database="master", # Connect to master to list DBs
                login_timeout=15,
                timeout=30,
            )
            cursor = conn.cursor(as_dict=True)
            
            # 1. List Databases
            print("[DB] Available databases:")
            cursor.execute("SELECT name FROM sys.databases")
            dbs = cursor.fetchall()
            for d in dbs:
                print(f" - {d['name']}")
            
            # 2. Connect back to AmbarNovoOn and search by description
            print(f"[SEARCH] Searching for 'Luminaria' in {company['erp_database']}...")
            conn.select_db(company['erp_database'])
            cursor.execute("SELECT TOP 10 CODID, COD_INTERNO, DESCRICAO, VLR_VENDA FROM dbo.MATERIAIS WHERE DESCRICAO LIKE '%LUMINARIA%'")
            matches = cursor.fetchall()
            if matches:
                print("FOUND LUMINARIAS:")
                for m in matches:
                    print(m)
            else:
                print("No 'Luminaria' found in current DB.")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
