import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Global Value Search for 54.9/66.9 in AnimoShop...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 1"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            dbs = ["AmbarAnimoShop", "AnimoShop"]
            target_vals = [54.9, 66.9]
            
            for db_name in dbs:
                print(f"\n--- SCANNING DB: {db_name} ---")
                try:
                    conn = pymssql.connect(
                        server=company["erp_server"],
                        user=company["erp_user"],
                        password=company["erp_password"],
                        database=db_name,
                        login_timeout=15,
                        timeout=120,
                    )
                    cursor = conn.cursor(as_dict=True)
                    
                    # Search all tables for these values
                    # We'll focus on columns that look like prices
                    cursor.execute("SELECT t.name as table_name, c.name as col_name "
                                   "FROM sys.tables t JOIN sys.columns c ON t.object_id = c.object_id "
                                   "JOIN sys.types ty ON c.user_type_id = ty.user_type_id "
                                   "WHERE ty.name IN ('decimal', 'numeric', 'float', 'real', 'money') "
                                   "AND (t.name LIKE '%SITE%' OR t.name LIKE '%ECOM%' OR t.name LIKE '%PRECO%' OR t.name LIKE '%MATERIAIS%')")
                    candidates = cursor.fetchall()
                    
                    seen_tables = set()
                    for cand in candidates:
                        t = cand['table_name']
                        c = cand['col_name']
                        
                        try:
                            # Search for the value in this specific column
                            query = f"SELECT TOP 1 * FROM {t} WHERE [{c}] IN (54.9, 66.9, 54.90, 66.90)"
                            cursor.execute(query)
                            match = cursor.fetchone()
                            if match:
                                print(f"!!! MATCH FOUND !!!")
                                print(f"  Table: {t}")
                                print(f"  Column: {c}")
                                print(f"  Sample Row: {match}")
                                # If we find it, stop for this table
                        except:
                            pass
                            
                    conn.close()
                except Exception as e:
                    print(f"Error with {db_name}: {e}")
                    
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
