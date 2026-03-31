import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[IDENTITY CHECK] Verifying SQL Server Database names for company IDs 1 and 2...")
    async for db in get_async_session():
        for comp_id in [1, 2]:
            res = await db.execute(text(f"SELECT id, name, erp_database FROM companies WHERE id = {comp_id}"))
            company = dict(res.fetchone()._mapping)
            print(f"\nPareto ID {company['id']}: {company['name']} (Expected DB: {company['erp_database']})")
            
            token = company_context.set(company)
            try:
                conn = pymssql.connect(
                    server=company["erp_server"] if "erp_server" in company else os.getenv("ERP_SERVER"),
                    user=company["erp_user"] if "erp_user" in company else os.getenv("ERP_USER"),
                    password=company["erp_password"] if "erp_password" in company else os.getenv("ERP_PASSWORD"),
                    database=company["erp_database"],
                    login_timeout=15,
                    timeout=60,
                )
                cursor = conn.cursor()
                cursor.execute("SELECT DB_NAME()")
                actual_db = cursor.fetchone()[0]
                print(f"  ACTUAL SQL SERVER DATABASE: {actual_db}")
                
                # Check for a specific 'Animo' vs 'Novoon' marker in MATERIAIS
                cursor.execute("SELECT TOP 3 DESCRICAO FROM dbo.MATERIAIS")
                for r in cursor.fetchall():
                    print(f"  Example Item: {r[0]}")
                
                conn.close()
            except Exception as e:
                # If erp_server is missing in dict, try finding it in company context or env
                print(f"  [ERROR] {e}")
            finally:
                company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
