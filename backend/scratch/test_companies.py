import asyncio
from app.core.database import async_session_factory
from app.core.company import Company
from sqlalchemy import select

async def main():
    async with async_session_factory() as s:
        res = await s.execute(select(Company.id, Company.name))
        for cid, name in res.all():
            print(f"ID: {cid} -> {name}")

if __name__ == "__main__":
    asyncio.run(main())
