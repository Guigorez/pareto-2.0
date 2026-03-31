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
            # Search for tables and their columns that match 'SITE'
            print("--- SEARCHING 'SITE' COLUMNS ---")
            query = "SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME LIKE '%SITE%' ORDER BY TABLE_NAME"
            df = read_erp_polars(query)
            print(df)
            
            # Search for tables with 'MARKET'
            print("\n--- SEARCHING 'MARKET' COLUMNS ---")
            query2 = "SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME LIKE '%MARKET%' ORDER BY TABLE_NAME"
            df2 = read_erp_polars(query2)
            print(df2)
            
            # Search for tables with image columns
            print("\n--- SEARCHING FOR IMAGE SIGNATURE COLUMNS (TITULO, COD_INTERNO, ORIGEM_ID) ---")
            query3 = "SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME IN ('TITULO', 'COD_INTERNO', 'ORIGEM_ID')"
            df3 = read_erp_polars(query3)
            print(df3)

        except Exception as e:
            print(f"Error: {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
