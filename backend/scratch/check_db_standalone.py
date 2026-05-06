
import asyncio
import os
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text

DATABASE_URL = "postgresql+asyncpg://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"

async def check_companies():
    engine = create_async_engine(DATABASE_URL)
    async with engine.connect() as conn:
        result = await conn.execute(text("SELECT id, name, schema_name FROM companies WHERE is_active = true"))
        companies = result.fetchall()
        print("\n--- Active Companies ---")
        for c in companies:
            print(f"ID: {c.id}, Name: {c.name}, Schema: {c.schema_name}")
        print("------------------------\n")
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(check_companies())
