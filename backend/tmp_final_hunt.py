import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Final Attempt - Using Legacy syscolumns for performance...")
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
                timeout=60, # Increased timeout for this final push
            )
            cursor = conn.cursor(as_dict=True)
            
            # Using syscolumns is often way faster than sys.columns on overloaded DBs
            query = """
                SELECT t.name AS table_name, c.name AS column_name
                FROM sysobjects t
                INNER JOIN syscolumns c ON t.id = c.id
                WHERE c.name = 'VLR_SITE2' OR c.name = 'COMISSAO_SKU'
                AND t.xtype = 'U'
            """
            
            print("[HUNT] Executing legacy metadata query...")
            cursor.execute(query)
            matches = cursor.fetchall()
            
            if matches:
                print(f"!!! MATCHES FOUND: {len(matches)}")
                for m in matches:
                    print(f"Table: {m['table_name']} | Column: {m['column_name']}")
            else:
                print("[HUNT] No matches found for VLR_SITE2 / COMISSAO_SKU in legacy views.")
                
            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
