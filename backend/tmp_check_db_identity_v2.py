import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[IDENTITY CHECK] Verifying SQL Server Database names and contents...")
    async for db in get_async_session():
        # List all companies first
        res = await db.execute(text("SELECT id, name, erp_database FROM companies"))
        companies = [dict(r._mapping) for r in res.fetchall()]
        print(f"Companies in Pareto DB: {[ (c['id'], c['name']) for c in companies]}")
        
        for company in companies:
            comp_id = company['id']
            if comp_id not in [1, 2]: continue
            
            print(f"\n--- Checking Pareto ID {comp_id}: {company['name']} ---")
            token = company_context.set(company)
            try:
                # Use environment fallback for local dev if erp_server is missing in table
                server = company.get("erp_server") or os.getenv("ERP_SERVER")
                user = company.get("erp_user") or os.getenv("ERP_USER")
                password = company.get("erp_password") or os.getenv("ERP_PASSWORD")
                
                conn = pymssql.connect(
                    server=server,
                    user=user,
                    password=password,
                    database=company["erp_database"],
                    login_timeout=15,
                    timeout=30,
                )
                cursor = conn.cursor()
                cursor.execute("SELECT DB_NAME()")
                actual_db = cursor.fetchone()[0]
                print(f"  SQL SERVER DATABASE: {actual_db}")
                
                cursor.execute("SELECT TOP 2 DESCRICAO FROM dbo.MATERIAIS")
                items = cursor.fetchall()
                for i in items:
                    print(f"  Sample Item: {i[0]}")
                
                conn.close()
            except Exception as e:
                print(f"  [ERROR] {e}")
            finally:
                company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
