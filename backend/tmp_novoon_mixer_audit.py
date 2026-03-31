import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[MIXER AUDIT] Searching for 'MIXER' in Novoon database (ID 2)...")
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
            
            # Focused search on MIXERS
            print("\nSearching MATERIAIS for 'MIXER':")
            cursor.execute("SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA, VLR_SITE1, VLR_SITE2 FROM dbo.MATERIAIS "
                           "WHERE DESCRICAO LIKE '%MIXER%'")
            rows = cursor.fetchall()
            for r in rows:
                print(r)

            print("\nSearching ECOM_SKU_LOGS for Mixers (if any):")
            # Try to find any logs for these IDs or SKUs
            skus = [r['COD_INTERNO'].strip() for r in rows if r['COD_INTERNO']]
            if skus:
                sku_list = "('" + "','".join(skus) + "')"
                cursor.execute(f"SELECT AUTOID, SKU, VLR1, VLR2, DATAHR FROM dbo.ECOM_SKU_LOGS WHERE SKU IN {sku_list} ORDER BY DATAHR DESC")
                logs = cursor.fetchall()
                for l in logs:
                    print(l)

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
