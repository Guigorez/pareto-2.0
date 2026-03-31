import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[FINAL] Finding 390.5 in Novoon MATERIAIS...")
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
            
            # Simple direct target
            cursor.execute("SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA, VLR_SITE1, VLR_SITE2 "
                           "FROM dbo.MATERIAIS WHERE VLR_VENDA = 390.5")
            rows = cursor.fetchall()
            if rows:
                print(f"!!! FOUND {len(rows)} MATCHES !!!")
                for r in rows:
                    print(r)
            else:
                print("No match for 390.5 exactly. Checking 390.50, 390,5...")
                cursor.execute("SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA "
                               "FROM dbo.MATERIAIS WHERE DESCRICAO LIKE '%FRITADEIRA%' AND DESCRICAO LIKE '%12L%'")
                rows = cursor.fetchall()
                for r in rows:
                    print(r)

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
