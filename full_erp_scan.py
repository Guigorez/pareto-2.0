
import asyncio
import os
import sys
import polars as pl
from datetime import date

# Setup paths
project_root = os.getcwd()
backend_path = os.path.join(project_root, "backend")
sys.path.append(backend_path)

from app.core.database import read_erp_polars
from app.core.context import company_context

async def main():
    target_date = "2026-03-25"
    print(f"\n--- Full ERP Scan for {target_date} ---")

    company = {
        "id": 2,
        "name": "Novoon",
        "erp_server": "erp.ambarxcall.com.br",
        "erp_database": "AmbarAnimoShop",
        "erp_user": "animoshop",
        "erp_password": "animo*shop1234"
    }
    company_context.set(company)

    # Full query, NO filter on status/cancel, just date
    query = f"""
    SELECT 
        p.PEDIDO, p.DTAPROVACAO, p.DATA, p.STATUS, p.POSICAO, p.POSICAO_API, p.DTCANCELAMENTO, p.ETAPA,
        e.ORIGEM_NOME as channel
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
    WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) = '{target_date}'
    """
    
    df = read_erp_polars(query)
    print(f"Total rows found in ERP: {len(df)}")
    if not df.is_empty():
        print(df)
    else:
        print("No orders found in ERP for this date.")

if __name__ == "__main__":
    asyncio.run(main())
