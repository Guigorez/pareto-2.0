import asyncio
import os
import sys
import sqlite3

# Add current dir to path
sys.path.append(os.getcwd())

from app.core.context import company_context
from app.core.database import read_erp_polars

async def compare_dates(order_id: int):
    # 1. Fetch company data
    db_path = "pareto_app.db"
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.execute("SELECT * FROM companies WHERE name = 'Novoon'")
    cols = [column[0] for column in cur.description]
    row = cur.fetchone()
    conn.close()
    
    company_data = dict(zip(cols, row))
    token = company_context.set(company_data)
    
    # 2. Query ERP with specific columns
    query = f"""
        SELECT PEDIDO, DATA, DTAPROVACAO, DTAIMPORTACAO, STATUS
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)
        WHERE PEDIDO = {order_id}
    """
    try:
        df = read_erp_polars(query)
        if df.is_empty():
            print(f"Order {order_id} not found.")
            return
            
        print(f"--- Dates for Order {order_id} ---")
        print(df)
                
    except Exception as e:
        print(f"Error: {e}")
    finally:
        company_context.reset(token)

if __name__ == "__main__":
    asyncio.run(compare_dates(2892))
