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
            # Using sys.columns for speed
            print("--- SEARCHING sys.columns FOR 'VLR_SITE2' ---")
            query = """
            SELECT t.name AS table_name, c.name AS column_name
            FROM sys.columns c
            JOIN sys.tables t ON c.object_id = t.object_id
            WHERE c.name LIKE '%VLR_SITE2%'
            """
            df = read_erp_polars(query)
            print(df)
            
            print("\n--- SEARCHING sys.columns FOR 'VLR_SITE1' ---")
            query2 = """
            SELECT t.name AS table_name, c.name AS column_name
            FROM sys.columns c
            JOIN sys.tables t ON c.object_id = t.object_id
            WHERE c.name LIKE '%VLR_SITE1%'
            """
            df2 = read_erp_polars(query2)
            print(df2)

            print("\n--- SEARCHING sys.columns FOR 'COMISSAO_SKU' ---")
            query3 = """
            SELECT t.name AS table_name, c.name AS column_name
            FROM sys.columns c
            JOIN sys.tables t ON c.object_id = t.object_id
            WHERE c.name LIKE '%COMISSAO_SKU%'
            """
            df3 = read_erp_polars(query3)
            print(df3)

        except Exception as e:
            print(f"Error: {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
