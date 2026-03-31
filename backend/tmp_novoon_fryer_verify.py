import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[VERIFY] Checking Novoon SKU 5000 (127V) vs SKU 5001 (220V)...")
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
            
            skus = ['5000', '5001']
            for sku in skus:
                print(f"\n[MATERIAIS] SKU {sku}:")
                cursor.execute(f"SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA, VLR_SITE1, VLR_SITE2 FROM dbo.MATERIAIS WHERE COD_INTERNO = '{sku}'")
                row = cursor.fetchone()
                if row:
                    print(row)
                else:
                    print(f"SKU {sku} not found.")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
