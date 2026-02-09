import sys
import os
import asyncio


# Correct CWD to backend root
BACKEND_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../'))
os.chdir(BACKEND_ROOT)
sys.path.append(BACKEND_ROOT)


from dotenv import load_dotenv
env_path = os.path.join(BACKEND_ROOT, ".env")
print(f"Loading env from: {env_path}")
if os.path.exists(env_path):
    load_dotenv(env_path, override=True)
else:
    print("!!! ENV FILE NOT FOUND !!!")

import os
print(f"ENV DATABASE_URL: {os.environ.get('DATABASE_URL')}")
print(f"ENV DB_DRIVER: {os.environ.get('DB_DRIVER')}")

import pyodbc
try:
    print(f"Available ODBC Drivers: {pyodbc.drivers()}")
except:
    pass

from sqlalchemy import create_engine
from sqlmodel import Session
from app.core.config import settings
from app.modules.sales.sync_service import SyncService

def run():
    print(f"Working Directory: {os.getcwd()}")
    print("Iniciando sync manual de 2026...")
    
    db_url = settings.DATABASE_URL
    print(f"Connecting to Local DB: {db_url}")
    print(f"Connecting to ERP: {settings.DB_SERVER} with Driver: {settings.DB_DRIVER}")
    
    engine = create_engine(db_url)

    # Patch DB for missing column
    from sqlalchemy import text
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE sales ADD COLUMN synced_at DATETIME"))
            conn.commit()
            print("Added 'synced_at' column to sales table.")
        except Exception as e:
            # Likely already exists
            print(f"Column check: {e}")

    with Session(engine) as session:
        SyncService.sync_historical_sales(session, 2026)
        print("Sync 2026 concluído.")

if __name__ == "__main__":
    run()
