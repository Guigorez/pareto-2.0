import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session
from app.core.context import company_context

async def main():
    print("[HUNT] Focused AnimoShop Pricing Hunt...")
    async for db in get_async_session():
        # Get Company 1 (AnimoShop Dev)
        res = await db.execute(text("SELECT * FROM companies WHERE id = 1"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            # We will try both databases if one fails
            dbs_to_try = [company["erp_database"], "AmbarAnimoShop"]
            
            for db_name in dbs_to_try:
                print(f"\n--- TRYING DATABASE: {db_name} ---")
                try:
                    conn = pymssql.connect(
                        server=company["erp_server"],
                        user=company["erp_user"],
                        password=company["erp_password"],
                        database=db_name,
                        login_timeout=15,
                        timeout=60,
                    )
                    cursor = conn.cursor(as_dict=True)
                    
                    # 1. Look for SKU 102006
                    sku = '102006'
                    print(f"[MATERIAIS] Searching for SKU {sku}...")
                    cursor.execute(f"SELECT * FROM dbo.MATERIAIS WHERE COD_INTERNO = '{sku}' OR CODID = '{sku}'")
                    materials = cursor.fetchall()
                    
                    if materials:
                        print(f"FOUND {len(materials)} row(s) in MATERIAIS.")
                        for row in materials:
                            print("\n[ROW DATA]")
                            # Filter for values 54.9 or 66.9 or any "SITE" columns
                            site_info = {k: v for k, v in row.items() if "SITE" in k.upper() or v in [54.9, 66.9, 54.90, 66.90]}
                            if site_info:
                                print("!!! SITE DATA FOUND IN MATERIAIS !!!")
                                for k, v in site_info.items():
                                    print(f"  {k}: {v}")
                            else:
                                print("No direct site/pinpoint matches in this row. Full row columns with values:")
                                # Print any column that has a value and looks like a price
                                for k, v in row.items():
                                    if v and ("VLR" in k.upper() or "PRECO" in k.upper() or "TABELA" in k.upper()):
                                        print(f"  {k}: {v}")
                    else:
                        print(f"SKU {sku} not found in {db_name}.dbo.MATERIAIS.")

                    # 2. General scan for the values in any table that looks site-related
                    cursor.execute("SELECT name FROM sys.tables WHERE name LIKE '%SITE%' OR name LIKE '%ECOM%' OR name LIKE '%PRECO%'")
                    candidate_tables = cursor.fetchall()
                    if candidate_tables:
                        print(f"\n[SCAN] Found {len(candidate_tables)} site-related tables. Checking for SKU {sku} or values 54.9/66.9...")
                        for t_info in candidate_tables:
                            t_name = t_info['name']
                            try:
                                cursor.execute(f"SELECT TOP 1 * FROM {t_name}")
                                # Just check if the table has common SKU columns
                                # We'll try to guess the SKU column name
                                suspects = ["CODID", "COD_INTERNO", "SKU", "REF", "CODPRODUTO", "MATERIAL_ID"]
                                cursor.execute(f"SELECT TOP 0 * FROM {t_name}")
                                t_cols = [c[0] for c in cursor.description]
                                match_cols = [c for c in t_cols if c.upper() in suspects]
                                
                                if match_cols:
                                    where = " OR ".join([f"[{c}] = '{sku}'" for c in match_cols])
                                    cursor.execute(f"SELECT * FROM {t_name} WHERE {where}")
                                    t_matches = cursor.fetchall()
                                    if t_matches:
                                        print(f"!!! MATCH IN TABLE {t_name} FOR SKU {sku}:")
                                        for tm in t_matches:
                                            print(tm)
                            except:
                                pass

                    conn.close()
                except Exception as db_err:
                    print(f"Error connecting/querying {db_name}: {db_err}")
                
        except Exception as e:
            print(f"[ERROR] {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
