import asyncio
import os
import sys
import sqlite3

# Add current dir to path
sys.path.append(os.getcwd())

from app.core.context import company_context
from app.core.database import read_erp_polars

async def inspect_erp_order(order_id: int):
    # 1. Fetch company data from local DB
    db_path = "pareto_app.db"
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.execute("SELECT * FROM companies WHERE name = 'Novoon'")
    cols = [column[0] for column in cur.description]
    row = cur.fetchone()
    conn.close()
    
    if not row:
         print("Company Novoon not found in local DB.")
         return
         
    company_data = dict(zip(cols, row))
    
    # 2. Set Context
    token = company_context.set(company_data)
    
    # 3. Query ERP
    query = f"""
        SELECT TOP 1 *
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)
        WHERE PEDIDO = {order_id}
    """
    try:
        df = read_erp_polars(query)
        if df.is_empty():
            print(f"Order {order_id} not found in ERP.")
            return
            
        print(f"--- ERP Data for Order {order_id} ---")
        for col in df.columns:
            val = df[col][0]
            if val is not None and val != "":
                print(f"{col}: {val}")
                
    except Exception as e:
        print(f"Error: {e}")
    finally:
        company_context.reset(token)

if __name__ == "__main__":
    asyncio.run(inspect_erp_order(2892))
