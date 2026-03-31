import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session, read_erp_polars
from app.core.context import company_context

async def main():
    print("[HUNT] Searching for SKU 102006 in MATERIAIS...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            # Check if 102006 is CODID or COD_INTERNO
            query = """
                SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA, PRECO_TABELA
                FROM dbo.MATERIAIS
                WHERE COD_INTERNO = '102006' OR CODID = 102006
            """
            df = read_erp_polars(query)
            if not df.is_empty():
                print("FOUND PRODUCT 102006:")
                print(df)
                
                codid = df[0, "CODID"]
                print(f"Internal CODID is: {codid}")
                
                # Now look for site prices related to this CODID or COD_INTERNO
                print(f"[HUNT] Searching for prices 54.9 or 66.9 for CODID {codid}...")
                
                # Try common price tables with the target values
                search_queries = [
                    f"SELECT * FROM dbo.MATERIAIS_PRECOS WHERE (PRECO = 54.9 OR PRECO = 66.9) AND (CODID = {codid} OR PRODUTO = {codid})",
                    f"SELECT * FROM dbo.E_COM_PRODUTO_PRECO WHERE (PRECO = 54.9 OR PRECO = 66.9) AND (CODID = {codid} OR PRODUTO = {codid})",
                    f"SELECT * FROM dbo.TABELA_PRECO_ITENS WHERE (PRECO = 54.9 OR PRECO = 66.9) AND (MATERIAL_ID = {codid} OR PRODUTO_ID = {codid})"
                ]
                
                for sq in search_queries:
                    try:
                        res_p = read_erp_polars(sq)
                        if not res_p.is_empty():
                            print(f"SUCCESS in query: {sq}")
                            print(res_p)
                    except Exception:
                        pass

            else:
                print("SKU 102006 NOT FOUND in MATERIAIS.")

        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
