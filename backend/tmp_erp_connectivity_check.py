import asyncio
import os
import sys
import pymssql
from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
from app.core.database import get_async_session

async def check_connectivity():
    print("[CONNECTIVITY AUDIT] Checking Animoshop and Novoon SQL Servers...")
    async for db in get_async_session():
        res = await db.execute(text("SELECT id, name, erp_server, erp_user, erp_password, erp_database FROM companies WHERE id IN (1, 2) ORDER BY id"))
        companies = [dict(r._mapping) for r in res.fetchall()]
        
        for c in companies:
            print(f"\n--- Checking Pareto ID {c['id']}: {c['name']} ---")
            print(f"Target Database: {c['erp_database']}")
            try:
                # Set a very short login timeout to detect "down" quickly
                conn = pymssql.connect(
                    server=c["erp_server"],
                    user=c["erp_user"],
                    password=c["erp_password"],
                    database=c["erp_database"],
                    login_timeout=10,
                    timeout=30,
                )
                cursor = conn.cursor()
                cursor.execute("SELECT @@VERSION")
                version = cursor.fetchone()[0]
                print(f"  [SUCCESS] Connected to SQL Server!")
                print(f"  Version: {version[:100]}...")
                conn.close()
            except Exception as e:
                print(f"  [FAILURE] Could not connect to {c['name']}!")
                print(f"  Error: {str(e)}")
        break

if __name__ == "__main__":
    asyncio.run(check_connectivity())
