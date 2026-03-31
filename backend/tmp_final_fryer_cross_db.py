import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[FINAL HUNT] Searching BOTH databases for 'fryer 12l' pricing...")
    
    async for db in get_async_session():
        for comp_id in [1, 2]:
            res = await db.execute(text(f"SELECT * FROM companies WHERE id = {comp_id}"))
            company = dict(res.fetchone()._mapping)
            print(f"\n--- Checking {company['name']} (ID {comp_id}) ---")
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
                
                # Check MATERIAIS with all possible fields
                cursor.execute("SELECT * FROM dbo.MATERIAIS WHERE DESCRICAO LIKE '%FRITADEIRA%' AND DESCRICAO LIKE '%12%'")
                rows = cursor.fetchall()
                for r in rows:
                    print(f"ID: {r['CODID']}, SKU: {r.get('COD_INTERNO','').strip()}, Desc: {r['DESCRICAO'].strip()}")
                    # Look for 390
                    for k, v in r.items():
                        if v and (v == 390.5 or v == 390.0 or str(v) == '390'):
                            print(f"  !!! PRICE MATCH IN MATERIAIS: {k} = {v}")
                        elif v and ("VLR" in k.upper() or "PRECO" in k.upper() or "SITE" in k.upper()):
                            if float(v) > 0 if isinstance(v, (int, float, complex)) or hasattr(v, '__float__') else False:
                                print(f"  {k}: {v}")

                # Check ECOM_SKU_LOGS
                try:
                    cursor.execute("SELECT TOP 10 * FROM dbo.ECOM_SKU_LOGS WHERE OPERACAO LIKE '%PRECO%' AND (VLR1 > 0 OR VLR2 > 0) ORDER BY DATAHR DESC")
                    logs = cursor.fetchall()
                    for l in logs:
                        print(f"  LOG Match: SKU {l.get('SKU')} VLR1:{l.get('VLR1')} VLR2:{l.get('VLR2')}")
                except: pass

                conn.close()
            except Exception as e:
                print(f"[ERROR] {e}")
            finally:
                company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
