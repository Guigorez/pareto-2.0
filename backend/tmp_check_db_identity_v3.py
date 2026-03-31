import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session

async def main():
    print("[HARDCODED IDENTITY CHECK]")
    async for db in get_async_session():
        res = await db.execute(text("SELECT id, name, erp_server, erp_user, erp_password, erp_database FROM companies WHERE id IN (1, 2)"))
        companies = [dict(r._mapping) for r in res.fetchall()]
        
        for c in companies:
            print(f"\nConnecting to Pareto ID {c['id']} ({c['name']})...")
            try:
                conn = pymssql.connect(
                    server=c["erp_server"],
                    user=c["erp_user"],
                    password=c["erp_password"],
                    database=c["erp_database"],
                    login_timeout=10
                )
                cursor = conn.cursor()
                cursor.execute("SELECT DB_NAME()")
                db_name = cursor.fetchone()[0]
                print(f"  SERVER-REPORTED DATABASE: {db_name}")
                
                cursor.execute("SELECT TOP 1 DESCRICAO FROM dbo.MATERIAIS")
                item = cursor.fetchone()[0]
                print(f"  FIRST ITEM IN MATERIAIS: {item}")
                
                conn.close()
            except Exception as e:
                print(f"  [ERROR] {e}")
        break

if __name__ == "__main__":
    asyncio.run(main())
