import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Identifying specific table for 54.9 price match...")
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
                timeout=120,
            )
            cursor = conn.cursor(as_dict=True)
            
            sku = '102006'
            
            # Based on previous output, these tables had matches
            tables_to_check = ["ECOM_SKU_MUL", "ECOM_SKU_LOG", "ECOM_PRODUTOS_LOG", "ECOM_OPERACAO_LOG", "ECOM_SKU_GET"]
            
            # Also find any table with VLR1 = 54.9
            cursor.execute("SELECT t.name FROM sys.tables t JOIN sys.columns c ON t.object_id = c.object_id WHERE c.name = 'VLR1'")
            tables_with_vlr1 = [r['name'] for r in cursor.fetchall()]
            
            all_tables = list(set(tables_to_check + tables_with_vlr1))
            
            for t in all_tables:
                print(f"Checking {t}...")
                try:
                    cursor.execute(f"SELECT TOP 5 * FROM {t} WHERE SKU LIKE '%{sku}%' AND (VLR1 = 54.9 OR VLR_SITE1 = 54.9 OR VALOR = 54.9)")
                    res = cursor.fetchall()
                    if res:
                        print(f"!!! FOUND MATCH IN TABLE: {t} !!!")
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
