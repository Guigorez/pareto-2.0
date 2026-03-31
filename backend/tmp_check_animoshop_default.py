import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[FINAL] Checking AnimoShop (default DB) for SKU 102006...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 1"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            db_name = "AnimoShop" # The default one
            conn = pymssql.connect(
                server=company["erp_server"],
                user=company["erp_user"],
                password=company["erp_password"],
                database=db_name,
                login_timeout=15,
                timeout=60,
            )
            cursor = conn.cursor(as_dict=True)
            
            sku = '102006'
            print(f"Searching in {db_name}.dbo.MATERIAIS...")
            cursor.execute(f"SELECT * FROM dbo.MATERIAIS WHERE COD_INTERNO = '{sku}' OR CODID = '{sku}'")
            row = cursor.fetchone()
            if row:
                print(f"!!! FOUND IN {db_name} !!!")
                for k, v in row.items():
                    if v and ("SITE" in k.upper() or v == 54.9 or v == 66.9):
                        print(f"  {k}: {v}")
            else:
                print(f"Not found in {db_name}.")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
