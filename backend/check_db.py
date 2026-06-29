import asyncio
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text

async def main():
    engine = create_async_engine('postgresql+asyncpg://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?ssl=require')
    async with engine.connect() as conn:
        try:
            count = await conn.execute(text('SELECT COUNT(*) FROM inventory_item_history'))
            print('Count:', count.scalar())
            rows = await conn.execute(text('SELECT * FROM inventory_item_history LIMIT 3'))
            print('Rows:', rows.fetchall())
        except Exception as e:
            print("Error:", e)

asyncio.run(main())
