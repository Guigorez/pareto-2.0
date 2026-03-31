import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[FINAL] Finding 390.5 in Novoon tabela_preco_item...")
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
            
            # Find the price 390.5
            cursor.execute("SELECT * FROM dbo.tabela_preco_item WHERE precovenda = 390.5")
            rows = cursor.fetchall()
            if rows:
                print(f"!!! FOUND {len(rows)} Price matches in tabela_preco_item !!!")
                for r in rows:
                    print(f"  Row: {r}")
                    # Try to find the material
                    p_id = r.get('produto_id') or r.get('produtounidade_id')
                    if p_id:
                        cursor.execute(f"SELECT CODID, COD_INTERNO, DESCRICAO FROM dbo.MATERIAIS WHERE CODID = {p_id}")
                        m = cursor.fetchone()
                        if m:
                            print(f"  Matches Material: {m}")
            else:
                print("No match for 390.5 in tabela_preco_item 'precovenda'.")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
