import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Checking tabela_preco_item for Novoon Air Fryers...")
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
            
            # Check for the IDs 416, 417 in the lowercase table
            cursor.execute("SELECT * FROM dbo.tabela_preco_item WHERE MATERIAIS_CODID IN (416, 417)")
            rows = cursor.fetchall()
            if rows:
                print(f"!!! FOUND {len(rows)} ROWS IN tabela_preco_item !!!")
                for r in rows:
                    print(r)
            else:
                print("No match for IDs 416, 417 in tabela_preco_item.")
                # Maybe searching by price?
                cursor.execute("SELECT * FROM dbo.tabela_preco_item WHERE VALOR = 390.5")
                rows = cursor.fetchall()
                for r in rows:
                    print(f"Price Match: {r}")

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
