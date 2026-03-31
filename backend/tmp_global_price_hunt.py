import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Global Price Search for 54.9/66.9...")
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
                timeout=45,
            )
            cursor = conn.cursor(as_dict=True)
            
            # Search for value 54.9 or 66.9 in common tables
            target_values = [54.9, 66.9, 54.90, 66.90]
            candidate_tables = ["MATERIAIS", "PRODUTOS_SITE_LOJAS", "ECOM_PRODUTOS", "TABELA_PRECO_ITENS", "MATERIAIS_PRECOS"]
            
            for table in candidate_tables:
                print(f"[CHECK] Searching in {table}...")
                try:
                    # Generic price column names
                    price_cols = ["VLR_VENDA", "PRECO", "VALOR", "VLR_SITE1", "VLR_SITE2", "PRECO_TABELA"]
                    # We first check if the table exists and what columns it has
                    cursor.execute(f"SELECT TOP 0 * FROM {table}")
                    cols = [c[0] for c in cursor.description]
                    
                    found_cols = [c for c in cols if c in price_cols]
                    if found_cols:
                        where_clause = " OR ".join([f"[{c}] IN (54.9, 66.9)" for c in found_cols])
                        query = f"SELECT * FROM {table} WHERE {where_clause}"
                        print(f"Executing: {query}")
                        cursor.execute(query)
                        matches = cursor.fetchall()
                        if matches:
                            print(f"!!! MATCH IN {table}:")
                            print(matches)
                except Exception as e:
                    # print(f"Skip {table}: {e}")
                    pass
            
            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
