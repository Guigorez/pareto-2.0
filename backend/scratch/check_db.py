
import asyncio
from sqlalchemy import text
from app.core.database import async_engine

async def check_companies():
    async with async_engine.connect() as conn:
        result = await conn.execute(text("SELECT id, name, schema_name FROM companies WHERE is_active = true"))
        companies = result.fetchall()
        print("\n--- Active Companies ---")
        for c in companies:
            print(f"ID: {c.id}, Name: {c.name}, Schema: {c.schema_name}")
        print("------------------------\n")

if __name__ == "__main__":
    asyncio.run(check_companies())
