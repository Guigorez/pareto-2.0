import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[FINAL] Scanning for VLR1/VLR2 master table...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 1"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            db_name = "AmbarAnimoShop"
            conn = pymssql.connect(
                server=company["erp_server"],
                user=company["erp_user"],
                password=company["erp_password"],
                database=db_name,
                login_timeout=15,
                timeout=60,
            )
            cursor = conn.cursor(as_dict=True)
            
            # Find all tables with both VLR1 and VLR2
            query = """
            SELECT t.name 
            FROM sys.tables t 
            WHERE object_id IN (SELECT object_id FROM sys.columns WHERE name = 'VLR1')
              AND object_id IN (SELECT object_id FROM sys.columns WHERE name = 'VLR2')
            """
            cursor.execute(query)
            tables = [r['name'] for r in cursor.fetchall()]
            print(f"Tables with VLR1 and VLR2: {tables}")
            
            sku = '102006'
            for t in tables:
                if "LOG" in t.upper() or "AUD" in t.upper():
                    continue # Skip logs for now unless we need them
                try:
                    cursor.execute(f"SELECT * FROM {t} WHERE SKU LIKE '%{sku}%' OR COD_INTERNO LIKE '%{sku}%'")
                    res = cursor.fetchall()
                    if res:
                        print(f"!!! MASTER MATCH IN {t} !!!")
                        for r in res:
                            print(r)
                except:
                    pass

            conn.close()
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
