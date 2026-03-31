import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[FINAL] Verifying table for AUTOID 36460768...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 1"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            db_name = "AmbarAnimoShop"
            conn = pymssql.connect(
                server=company["erp_server"],
                user=company["erp_user"],
                password=company["erp_password"],
                database=db_name,
                login_timeout=15,
                timeout=60,
            )
            cursor = conn.cursor(as_dict=True)
            
            # The search for any table where AUTOID is this specific number
            cursor.execute("SELECT name FROM sys.tables WHERE object_id IN (SELECT object_id FROM sys.columns WHERE name = 'AUTOID')")
            tables = [r['name'] for r in cursor.fetchall()]
            
            target_id = 36460768
            for t in tables:
                try:
                    cursor.execute(f"SELECT * FROM {t} WHERE AUTOID = {target_id}")
                    row = cursor.fetchone()
                    if row:
                        print(f"!!! TABLE IDENTIFIED: {t} !!!")
                        print(row)
                        break
                except:
                    pass
            
            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
