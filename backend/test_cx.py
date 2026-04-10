import asyncio
import connectorx as cx
from app.core.database import _get_erp_credentials
from app.core.context import company_context

def test_cx():
    company = {"erp_server": "erp.ambarxcall.com.br", "erp_database": "AmbarAnimoShop", "erp_user": "animoshop", "erp_password": "animo*shop1234"}
    company_context.set(company)
    creds = _get_erp_credentials()
    
    # cx uses postgresql:// style. For SQL Server, it's mssql://
    conn_str = f"mssql://{creds['user']}:{creds['password']}@{creds['server']}:1433/{creds['database']}"
    
    try:
        # Fetch 1 row
        query = "SELECT top 1 1 as ok FROM nf where dt_emissao >= '2026-04-10'"
        df = cx.read_sql(conn_str, query)
        print("ConnectorX test SUCCESS")
        print(df)
    except Exception as e:
        print(f"CX ERROR: {e}")

if __name__ == '__main__':
    test_cx()
