import asyncio
import os
import sys

# Add current dir to path
sys.path.append(os.getcwd())

from app.core.database import read_erp_polars

async def inspect_erp_order(order_id: int):
    query = f"""
        SELECT TOP 1 *
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)
        WHERE PEDIDO = {order_id}
    """
    try:
        # read_erp_polars is not a coroutine based on common patterns, check if it needs await
        df = read_erp_polars(query)
        if df.is_empty():
            print(f"Order {order_id} not found in ERP.")
            return
            
        print(f"--- ERP Columns for Order {order_id} ---")
        for col in df.columns:
            val = df[col][0]
            if val is not None and val != "":
                print(f"{col}: {val}")
                
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(inspect_erp_order(2892))
