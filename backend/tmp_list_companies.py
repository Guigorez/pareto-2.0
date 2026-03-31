import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session

async def main():
    print("[COMPANIES] Listing all registered companies...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT id, name, erp_server, erp_database FROM companies"))
        rows = res.fetchall()
        for row in rows:
            print(dict(row._mapping))
        break

if __name__ == "__main__":
    asyncio.run(main())
