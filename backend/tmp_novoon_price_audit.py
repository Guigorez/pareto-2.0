import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[AUDIT] Counting records with site prices in Novoon (ID 2)...")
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
            
            # Count records with site price in MATERIAIS
            cursor.execute("SELECT COUNT(*) as cnt FROM dbo.MATERIAIS WHERE VLR_SITE1 > 0 OR VLR_SITE2 > 0")
            mat_cnt = cursor.fetchone()['cnt']
            print(f"MATERIAIS records with VLR_SITE1/2 > 0: {mat_cnt}")
            
            if mat_cnt > 0:
                print("Examples from MATERIAIS:")
                cursor.execute("SELECT TOP 5 CODID, COD_INTERNO, DESCRICAO, VLR_SITE1, VLR_SITE2 FROM dbo.MATERIAIS WHERE VLR_SITE1 > 0 OR VLR_SITE2 > 0")
                for r in cursor.fetchall():
                    print(r)

            # Count records with VLR1/2 > 0 in ECOM_SKU_LOGS
            try:
                cursor.execute("SELECT COUNT(*) as cnt FROM dbo.ECOM_SKU_LOGS WHERE VLR1 > 0 OR VLR2 > 0")
                log_cnt = cursor.fetchone()['cnt']
                print(f"ECOM_SKU_LOGS records with VLR1/2 > 0: {log_cnt}")
                
                if log_cnt > 0:
                    print("Examples from ECOM_SKU_LOGS:")
                    cursor.execute("SELECT TOP 5 AUTOID, SKU, VLR1, VLR2 FROM dbo.ECOM_SKU_LOGS WHERE VLR1 > 0 OR VLR2 > 0 ORDER BY DATAHR DESC")
                    for r in cursor.fetchall():
                        print(r)
            except:
                print("ECOM_SKU_LOGS search failed.")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
