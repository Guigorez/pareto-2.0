import asyncio
import os
import sys

# Add project root to path
sys.path.append(os.getcwd())

from app.core.database import get_async_session, read_erp_polars
from app.core.context import company_context
from sqlalchemy import text

async def main():
    print("[INIT] Searching for Preço Base in ERP...")
    
    async for db in get_async_session():
        # Get company context for Pareto (id 2)
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company_row = res.fetchone()
        if not company_row:
            print("[ERROR] Company 2 not found.")
            return
            
        company = dict(company_row._mapping)
        token = company_context.set(company)
        
        try:
            # Query the product master for 12L Air Fryers (416, 417)
            # Selecting common pricing fields
            query = """
                SELECT 
                    CODID, 
                    DESCRICAO, 
                    VLR_VENDA,
                    PRECO_TABELA, 
                    VLR_CUSTO, 
                    PRECO_MINIMO,
                    PRECO_ESPECIAL
                FROM dbo.MATERIAIS 
                WHERE CODID IN (416, 417)
            """
            df = read_erp_polars(query)
            
            if df.is_empty():
                print("[WARN] No product found in ERP for IDs 416, 417.")
            else:
                print("[RESULT] ERP Pricing Data:")
                print(df)
                
        except Exception as e:
            print(f"[ERROR] ERP Query failed: {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
