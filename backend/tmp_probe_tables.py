import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

# Add the backend directory to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))

from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Starting Direct Table Probe...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        
        token = company_context.set(company)
        try:
            conn = pymssql.connect(
                server=company["erp_server"],
                user=company["erp_user"],
                password=company["erp_password"],
                database=company["erp_database"],
                login_timeout=15,
                timeout=30,
            )
            cursor = conn.cursor(as_dict=True)
            
            # Likely candidates based on screenshot/common patterns
            candidates = [
                "ECOM_PRODUTOS", "INTEGRA_PRODUTOS", "PRODUTOS_SITE", 
                "MATERIAIS_PRECOS", "TABELA_PRECO_ITEM", "E_COM_PRODUTO",
                "MARKETPLACE_PRODUTOS", "ANYMARKET_PRODUTOS", "ATON_PRODUTOS"
            ]
            
            for table in candidates:
                print(f"[CHECK] Testing {table}...")
                try:
                    cursor.execute(f"SELECT TOP 1 * FROM {table}")
                    row = cursor.fetchone()
                    if row:
                        print(f"SUCCESS: {table} columns found: {list(row.keys())}")
                        if "VLR_SITE2" in row:
                            print(f"CRITICAL: FOUND VLR_SITE2 in {table}!")
                            break
                except Exception:
                    pass # Table doesn't exist
            
            # If not found, list ALL tables matching ECOM/SITE
            print("[HUNT] Listing candidate tables from sys.tables...")
            cursor.execute("SELECT name FROM sys.tables WHERE name LIKE '%E%COM%' OR name LIKE '%SITE%' OR name LIKE '%INTEGRA%'")
            tables = cursor.fetchall()
            for t in tables:
                print(f"Candidate: {t['name']}")
                
            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
