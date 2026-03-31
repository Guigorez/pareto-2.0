import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Searching Novoon for ANY Air Fryer 12L with Price...")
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
            
            # Search by partial description to find ALL candidate records
            cursor.execute("SELECT * FROM dbo.MATERIAIS WHERE DESCRICAO LIKE '%FRITADEIRA%' AND DESCRICAO LIKE '%12%'")
            rows = cursor.fetchall()
            if rows:
                print(f"Found {len(rows)} matching records.")
                for r in rows:
                    if r['VLR_VENDA'] and float(r['VLR_VENDA']) > 0:
                        print(f"\n!!! ACTIVE RECORD FOUND (ID {r['CODID']}) !!!")
                        for k, v in r.items():
                            if v: print(f"  {k}: {v}")
                    else:
                        print(f"  Record ID {r['CODID']} ({r['COD_INTERNO'].strip()}) has price 0.0")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
