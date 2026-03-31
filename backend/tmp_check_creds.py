import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session

async def main():
    print("[CREDENTIALS] Fetching ERP credentials for Company ID 2...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT id, name, erp_server, erp_database, erp_user FROM companies WHERE id = 2"))
        row = res.fetchone()
        if row:
            print(dict(row._mapping))
        else:
            print("Company ID 2 not found.")
        break

if __name__ == "__main__":
    asyncio.run(main())
