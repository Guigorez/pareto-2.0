import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    target_val = 390.5
    print(f"[HUNT] Searching for value {target_val} in Novoon (ID 2)...")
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
            
            # Search in common pricing tables first
            tables = ['MATERIAIS', 'ECOM_SKU_LOGS', 'TABELA_PRECO_ITENS', 'PEDIDO_MATERIAIS_ITENS_CLIENTE', 'ECOM_PRODUTO']
            for t in tables:
                print(f"Checking {t}...")
                try:
                    cursor.execute(f"SELECT * FROM {t}")
                    rows = cursor.fetchall()
                    for r in rows:
                        for k, v in r.items():
                            try:
                                if v and abs(float(v) - target_val) < 0.01:
                                    print(f"!!! MATCH IN {t} !!!")
                                    print(f"  Column: {k}")
                                    print(f"  Row ID: {r.get('CODID') or r.get('AUTOID') or r.get('ID')}")
                                    # Print few identifying columns
                                    print(f"  SKU/Desc: {r.get('SKU') or r.get('COD_INTERNO') or r.get('DESCRICAO')}")
                            except:
                                continue
                except Exception as e:
                    print(f"  Skip {t}: {e}")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
