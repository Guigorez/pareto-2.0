import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Searching in ANIMOSHOP (Company ID 1) for SKU 102006...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 1"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            conn = pymssql.connect(
                server=company["erp_server"],
                user=company["erp_user"],
                password=company["erp_password"],
                database=company["erp_database"],
                login_timeout=15,
                timeout=30,
            )
            cursor = conn.cursor(as_dict=True)
            
            # 1. Search for SKU 102006 in MATERIAIS
            print(f"[SEARCH] Searching for '102006' in {company['erp_database']}.MATERIAIS...")
            cursor.execute("SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA FROM dbo.MATERIAIS WHERE COD_INTERNO = '102006' OR CODID = '102006'")
            matches = cursor.fetchall()
            if matches:
                print("FOUND PRODUCT:")
                for m in matches:
                    print(m)
            else:
                print("SKU 102006 NOT FOUND in MATERIAIS.")

            # 2. Look for VLR_SITE2 in MATERIAIS
            print("[COLUMNS] Checking for pricing columns in MATERIAIS...")
            cursor.execute("SELECT TOP 0 * FROM dbo.MATERIAIS")
            cols = [c[0] for c in cursor.description]
            found = [c for c in cols if "SITE" in c or "PRECO" in c or "VLR" in c]
            print(f"Canditate columns in MATERIAIS: {found}")
            
            if "VLR_SITE2" in cols:
                print("!!! VLR_SITE2 EXISTS IN MATERIAIS !!!")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
