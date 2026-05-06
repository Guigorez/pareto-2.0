import asyncio
from app.core.database import async_session_factory
from sqlalchemy import text

async def f():
    async with async_session_factory() as s:
        res = await s.execute(text('SELECT id, name, slug FROM companies'))
        print(res.fetchall())

if __name__ == "__main__":
    asyncio.run(f())
