import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Novoon Pricing Hunt (Air Fryer 12L 220v)...")
    async for db in get_async_session():
        # Get Company 2 (Novoon)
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
                timeout=60,
            )
            cursor = conn.cursor(as_dict=True)
            
            # 1. Search for Product
            print(f"[MATERIAIS] Searching for 'Fritadeira 12L' and '220v' in {company['erp_database']}...")
            cursor.execute("SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA, VLR_SITE1, VLR_SITE2 FROM dbo.MATERIAIS "
                           "WHERE DESCRICAO LIKE '%FRITADEIRA%' AND DESCRICAO LIKE '%12L%' AND DESCRICAO LIKE '%220V%'")
            matches = cursor.fetchall()
            
            if matches:
                print(f"FOUND {len(matches)} row(s) in MATERIAIS.")
                for row in matches:
                    print(row)
            else:
                print("No exact 'Fritadeira 12L 220v' found in MATERIAIS. Trying broader search...")
                cursor.execute("SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA, VLR_SITE1, VLR_SITE2 FROM dbo.MATERIAIS "
                               "WHERE DESCRICAO LIKE '%FRITADEIRA%' AND DESCRICAO LIKE '%12%'")
                matches = cursor.fetchall()
                for row in matches:
                    print(row)

            # 2. Also check ECOM_SKU_LOGS for recent prices if it exists
            try:
                sku = matches[0]['COD_INTERNO'] if matches else None
                if sku:
                    print(f"\n[ECOM] Checking ECOM_SKU_LOGS for SKU {sku}...")
                    cursor.execute(f"SELECT TOP 5 * FROM dbo.ECOM_SKU_LOGS WHERE SKU LIKE '%{sku.strip()}%' ORDER BY DATAHR DESC")
                    logs = cursor.fetchall()
                    for log in logs:
                        print(log)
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
