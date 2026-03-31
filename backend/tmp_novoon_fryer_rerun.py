import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] RE-RUNNING Novoon Fryer Hunt...")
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
            
            cursor.execute("SELECT * FROM dbo.MATERIAIS WHERE DESCRICAO LIKE '%FRITADEIRA%' AND DESCRICAO LIKE '%12%'")
            matches = cursor.fetchall()
            print(f"Total matches: {len(matches)}")
            for row in matches:
                print(f"ID: {row['CODID']}, SKU: {row['COD_INTERNO'].strip()}, Desc: {row['DESCRICAO'].strip()}")
                print(f"  VLR_VENDA: {row.get('VLR_VENDA')}, VLR_SITE1: {row.get('VLR_SITE1')}, VLR_SITE2: {row.get('VLR_SITE2')}")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
