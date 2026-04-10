import asyncio
from app.core.database import _get_erp_credentials
from sqlalchemy import create_engine, text
from app.core.context import company_context

def test():
    company = {"erp_server": "erp.ambarxcall.com.br", "erp_database": "AmbarAnimoShop", "erp_user": "animoshop", "erp_password": "animo*shop1234", "erp_driver": "SQL Server"}
    company_context.set(company)
    creds = _get_erp_credentials()
    
    server = creds['server']
    database = creds['database']
    username = creds['user']
    password = creds['password']
    
    conn_str = f"mssql+pyodbc://{username}:{password}@{server}/{database}?driver=ODBC+Driver+17+for+SQL+Server"
    
    engine = create_engine(conn_str)
    try:
        with engine.connect() as conn:
            res = conn.execute(text("SELECT top 1 1 as ok FROM nf where dt_emissao >= '2026-04-10'"))
            print(f"ERP query success. Result: {res.all()}")
    except Exception as e:
        print(f"CONNECTION ERROR: {e}")

if __name__ == '__main__':
    test()
