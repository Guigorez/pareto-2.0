import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Pinpoint Probe for Millenium/Integrator tables...")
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
                timeout=30,
            )
            cursor = conn.cursor(as_dict=True)
            
            # Very specific candidates based on common integrator UX/headers
            pinpoint_candidates = [
                "PRODUTOS_SITE_LOJAS",
                "PRODUTOS_ESPECIFICO_SITE",
                "E_COM_PRODUTO_PRECO",
                "MATERIAIS_PRECOS_SITE",
                "ECOM_PRODUTO_INTEGRACAO"
            ]
            
            for table in pinpoint_candidates:
                print(f"[PINPOINT] Checking {table}...")
                try:
                    cursor.execute(f"SELECT TOP 1 * FROM {table}")
                    row = cursor.fetchone()
                    if row:
                        print(f"!!! FOUND TABLE: {table}")
                        print(f"Columns: {list(row.keys())}")
                        if "VLR_SITE2" in row:
                            print(f"MATCH! 'VLR_SITE2' found in {table}")
                            # Now let's try to find our Air Fryer (IDs 416, 417 or COD_INTERNO/CODID)
                            print(f"[DATA] Searching for Air Fryer price in {table}...")
                            cursor.execute(f"SELECT * FROM {table} WHERE VLR_SITE2 > 300 AND VLR_SITE2 < 450")
                            prices = cursor.fetchall()
                            print(f"Results: {prices}")
                            break
                except Exception as e:
                    # Table probably doesn't exist
                    pass
            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
