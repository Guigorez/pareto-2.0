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
            # Test specific likely table names based on ECOM_ORIGEM presence
            candidate_tables = [
                "dbo.ECOM_PRODUTOS",
                "dbo.ECOM_PRECOS",
                "dbo.INTEGRA_PRODUTOS",
                "dbo.MARKETPLACE_PRODUTOS",
                "dbo.SITE_PRODUTOS",
                "dbo.PRODUTOS_SITE"
            ]
            
            for table in candidate_tables:
                print(f"--- CHECKING {table} ---")
                try:
                    # Just check if it exists and get columns
                    df = read_erp_polars(f"SELECT TOP 1 * FROM {table}")
                    print(f"SUCCESS: {table} columns found: {df.columns}")
                    # If VLR_SITE2 is in here, we win
                    if "VLR_SITE2" in df.columns:
                        print(f"MATCH FOUND IN {table}!")
                        # Get data for our Air Fryer
                        data = read_erp_polars(f"SELECT * FROM {table} WHERE SKU IN ('5000', '5001') OR COD_INTERNO IN ('416', '417')")
                        print(data)
                except Exception as e:
                    print(f"SKIP: {table} failed: {str(e)[:100]}")

        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
