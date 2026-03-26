import asyncio
import os
import sys

# Add project root to path
sys.path.append(os.getcwd())

from app.core.database import get_async_session, read_erp_polars
from app.core.context import company_context
from sqlalchemy import text

async def main():
    print("[INIT] Searching for specific price values in ERP...")
    
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        
        try:
            # 1. Check common columns in MATERIAIS for value ~390
            print("[1/2] Checking MATERIAIS for values near 390.50...")
            query_m = """
                SELECT TOP 5 CODID, DESCRICAO, VLR_VENDA, PRECO_TABELA, PRECO_MINIMO, PRECO_ESPECIAL, PRECO_VENDA
                FROM dbo.MATERIAIS
                WHERE VLR_VENDA BETWEEN 389 AND 392
                   OR PRECO_TABELA BETWEEN 389 AND 392
                   OR PRECO_MINIMO BETWEEN 389 AND 392
                   OR PRECO_VENDA BETWEEN 389 AND 392
            """
            df_m = read_erp_polars(query_m)
            if not df_m.is_empty():
                print("[FOUND] Matches in dbo.MATERIAIS:")
                print(df_m)
            else:
                print("[INFO] No direct matches in MATERIAIS main columns.")

            # 2. Try searching in price tables if they exist
            print("[2/2] Checking for Price Table items...")
            query_t = """
                SELECT TOP 5 * 
                FROM dbo.TABELA_PRECO_ITENS 
                WHERE PRECO BETWEEN 389 AND 392 
                   OR VALOR BETWEEN 389 AND 392
            """
            # We don't know if this table exists, so wrap in try-except
            try:
                df_t = read_erp_polars(query_t)
                if not df_t.is_empty():
                    print("[FOUND] Matches in dbo.TABELA_PRECO_ITENS:")
                    print(df_t)
            except Exception:
                print("[INFO] dbo.TABELA_PRECO_ITENS not found or query failed.")

        except Exception as e:
            print(f"[ERROR] ERP Query failed: {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
