import asyncio
from app.core.database import get_async_session, read_erp_polars
from app.core.context import company_context
from sqlalchemy import text

async def main():
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            print("--- LISTING ALL ERP TABLES (SYS.TABLES) ---")
            # List all tables matching potential keywords
            query = """
            SELECT name 
            FROM sys.tables 
            WHERE name LIKE '%SITE%' 
               OR name LIKE '%INTEGRA%' 
               OR name LIKE '%PRODUTO%' 
               OR name LIKE '%TABELA%' 
               OR name LIKE '%ANYMARKET%'
               OR name LIKE '%HUB2B%'
            ORDER BY name
            """
            df = read_erp_polars(query)
            print(df)
            
            # If the above fails or is empty, get first 100 tables
            if df.is_empty():
                print("\n--- FALLBACK: FIRST 100 TABLES ---")
                df2 = read_erp_polars("SELECT TOP 100 name FROM sys.tables ORDER BY name")
                print(df2)

        except Exception as e:
            print(f"Error: {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
