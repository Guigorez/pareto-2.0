
import sqlite3
import os
import asyncio
from sqlalchemy import text, select
from sqlalchemy.ext.asyncio import create_async_engine

db_path = os.path.abspath(os.path.join('backend', 'pareto_app.db'))
print(f"Checking DB at: {db_path}")

def check_sync():
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    print("Checking columns via sync sqlite3:")
    c.execute("PRAGMA table_info(purchase_import_operation)")
    cols = [r[1] for r in c.fetchall()]
    print(f"Cols: {cols}")
    
    print("Executing sample query via sync:")
    try:
        c.execute("SELECT created_at FROM purchase_import_operation LIMIT 1")
        print("Sync Success!")
    except Exception as e:
        print(f"Sync FAILED: {e}")
    conn.close()

async def check_async():
    url = f"sqlite+aiosqlite:///{db_path}"
    engine = create_async_engine(url)
    print("\nChecking via async engine:")
    async with engine.connect() as conn:
        try:
            res = await conn.execute(text("SELECT created_at FROM purchase_import_operation LIMIT 1"))
            print("Async Success!")
        except Exception as e:
            print(f"Async FAILED: {e}")
    await engine.dispose()

if __name__ == "__main__":
    check_sync()
    asyncio.run(check_async())
