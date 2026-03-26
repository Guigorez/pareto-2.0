
import asyncio
import os
import sys
import polars as pl
from sqlalchemy import text

# Setup paths
project_root = os.getcwd()
backend_path = os.path.join(project_root, "backend")
sys.path.append(backend_path)

from app.core.database import read_erp_polars
from app.core.context import company_context

async def main():
    # We suspect order 3415 is the one
    order_id = 3415
    print(f"\n--- Checking Order {order_id} in ERP ---")

    # Get Company 2 (Novoon) - I'll mock the creds if I can't query SQLite, but wait, I can just query the live DB for creds!
    # Or I can just trust that _get_erp_credentials() will work if I give it the right dict.
    
    # I'll fetch the company 2 data from Neon first to be sure
    # Since I'm in a python script, I'll just hardcode the context for a second or use a simple query
    company = {
        "id": 2,
        "name": "Novoon",
        "erp_server": "erp.ambarxcall.com.br",
        "erp_database": "AmbarAnimoShop",
        "erp_user": "animoshop",
        "erp_password": "animo*shop1234"
    }
    
    company_context.set(company)

    # Query without any filters to see WHAT it is
    query = f"""
    SELECT 
        p.PEDIDO, p.DTAPROVACAO, p.DATA, p.STATUS, p.POSICAO, p.POSICAO_API, p.DTCANCELAMENTO, p.ETAPA,
        p.SEUPEDIDO, p.INTEGRACAO, p.VLRFRETE
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    WHERE p.PEDIDO = {order_id}
    """
    
    df = read_erp_polars(query)
    if df.is_empty():
        print(f"Order {order_id} NOT FOUND in ERP.")
        
        # Let's check all orders for that day to see if there's another one
        query_all = """
        SELECT p.PEDIDO, p.DTAPROVACAO, p.DATA, p.STATUS, p.POSICAO
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) = '2026-03-25'
        """
        df_all = read_erp_polars(query_all)
        print(f"\nAll ERP orders for 2026-03-25 ({len(df_all)} found):")
        print(df_all)
    else:
        print(df.to_dicts())

if __name__ == "__main__":
    asyncio.run(main())
