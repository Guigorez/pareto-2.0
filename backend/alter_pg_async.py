import asyncio
import asyncpg
import os

env_vars = {}
with open('.env') as f:
    for line in f:
        if line.strip() and not line.startswith('#'):
            k, v = line.strip().split('=', 1)
            env_vars[k] = v

async def main():
    db_url = env_vars.get('DATABASE_URL')
    print("Connecting to DB...")
    conn = await asyncpg.connect(db_url)
    print("Altering table...")
    await conn.execute("ALTER TABLE purchase_item ADD COLUMN IF NOT EXISTS is_spare_part BOOLEAN DEFAULT FALSE;")
    await conn.execute("ALTER TABLE purchase_item ADD COLUMN IF NOT EXISTS spare_parts_json TEXT;")
    print("Success")
    await conn.close()

if __name__ == '__main__':
    asyncio.run(main())
