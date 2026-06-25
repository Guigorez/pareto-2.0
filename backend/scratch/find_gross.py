import asyncio
import os
import sys

sys.path.append(os.getcwd())

from app.core.database import get_async_session, read_erp_polars
from app.core.context import company_context
from sqlalchemy import text

async def main():
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = 2"))
        company = dict(res.fetchone()._mapping)
        token = company_context.set(company)
        try:
            print("--- MATERIAIS ---")
            q2 = "SELECT VLR_VENDA, VLR_CUSTO FROM dbo.MATERIAIS WHERE CODID = 489"
            df2 = read_erp_polars(q2)
            if not df2.is_empty():
                for k, v in df2.row(0, named=True).items():
                    print(f"{k}: {v}")
            else:
                print("MATERIAIS empty")

        except Exception as e:
            print(f"Error: {e}")
        finally:
            company_context.reset(token)
        break

if __name__ == "__main__":
    asyncio.run(main())
