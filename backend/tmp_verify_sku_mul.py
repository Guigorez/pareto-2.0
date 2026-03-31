import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[VERIFY] Checking ECOM_SKU_MUL for SKU 102006...")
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
            
            sku = '102006'
            cursor.execute(f"SELECT * FROM dbo.ECOM_SKU_MUL WHERE SKU = '{sku}'")
            rows = cursor.fetchall()
            
            if rows:
                print(f"!!! FOUND {len(rows)} ROWS IN ECOM_SKU_MUL !!!")
                for r in rows:
                    print(r)
            else:
                print(f"SKU {sku} NOT FOUND IN ECOM_SKU_MUL.")
                # Check column names if not found
                cursor.execute("SELECT TOP 0 * FROM dbo.ECOM_SKU_MUL")
                cols = [c[0] for c in cursor.description]
                print(f"Columns in ECOM_SKU_MUL: {cols}")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
