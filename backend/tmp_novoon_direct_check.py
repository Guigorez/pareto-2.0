import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[NOVOON ONLY] Checking Fryer 12L (220v) in Novoon database (ID 2)...")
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
            
            # Focused search on 12L 220v
            cursor.execute("SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA, VLR_SITE1, VLR_SITE2 FROM dbo.MATERIAIS "
                           "WHERE DESCRICAO LIKE '%FRITADEIRA%' AND DESCRICAO LIKE '%12L%' AND DESCRICAO LIKE '%220V%'")
            rows = cursor.fetchall()
            if rows:
                print(f"!!! FOUND {len(rows)} NOVOON MATERIAIS RECORDS !!!")
                for r in rows:
                    print(r)
            else:
                print("No record found in Novoon for Fryer 12L 220v.")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
