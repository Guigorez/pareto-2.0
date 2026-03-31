import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Pinpoint AnimoShop SKU 102006...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 1"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            # We found it in AmbarAnimoShop
            conn = pymssql.connect(
                server=company["erp_server"],
                user=company["erp_user"],
                password=company["erp_password"],
                database="AmbarAnimoShop",
                login_timeout=15,
                timeout=60,
            )
            cursor = conn.cursor(as_dict=True)
            
            sku = '102006'
            print(f"[MATERIAIS] Fetching full row for SKU {sku}...")
            cursor.execute(f"SELECT * FROM dbo.MATERIAIS WHERE COD_INTERNO = '{sku}' OR CODID = '{sku}'")
            row = cursor.fetchone()
            
            if row:
                print("!!! PRODUCT {sku} FOUND !!!")
                # Print every column with its value
                for k, v in row.items():
                    if v is not None and v != 0 and v != "":
                        print(f"  {k}: {v}")
                    elif "SITE" in k.upper():
                        print(f"  {k}: {v}")
            else:
                print(f"SKU {sku} NOT FOUND in AmbarAnimoShop.")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
