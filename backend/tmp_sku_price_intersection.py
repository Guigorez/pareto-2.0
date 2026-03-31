import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Precise SKU + Price Intersection Hunt...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 1"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            db_name = "AmbarAnimoShop" # Most promising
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
            target_vals = [54.9, 66.9, 54.90, 66.90]
            
            # Find all relevant tables
            cursor.execute("SELECT name FROM sys.tables WHERE name LIKE '%SITE%' OR name LIKE '%ECOM%' OR name LIKE '%PRECO%' OR name LIKE '%MATERIAIS%'")
            tables = [r['name'] for r in cursor.fetchall()]
            
            for t in tables:
                try:
                    cursor.execute(f"SELECT TOP 0 * FROM {t}")
                    cols = [c[0] for c in cursor.description]
                    
                    sku_cols = [c for c in cols if c.upper() in ["CODID", "COD_INTERNO", "SKU", "REF", "CODPRODUTO", "MATERIAL_ID"]]
                    price_cols = [c for c in cols if "SITE" in c.upper() or "PRECO" in c.upper() or "VLR" in c.upper() or "VALOR" in c.upper()]
                    
                    if sku_cols and price_cols:
                        sku_where = " OR ".join([f"[{c}] = '{sku}'" for c in sku_cols])
                        price_where = " OR ".join([f"([{c}] = 54.9 OR [{c}] = 66.9)" for c in price_cols])
                        
                        query = f"SELECT * FROM {t} WHERE ({sku_where}) AND ({price_where})"
                        cursor.execute(query)
                        matches = cursor.fetchall()
                        if matches:
                            print(f"\n!!! MATCH FOUND IN TABLE: {t} !!!")
                            for m in matches:
                                print(m)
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
