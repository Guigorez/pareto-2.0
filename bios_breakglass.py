#!/usr/bin/env python3
"""
Emergency Break-Glass Script for Pareto 2.0 BIOS.
Bypasses the application and allows direct database interaction
for emergency recovery (e.g., verifying database connection,
checking tables, or clearing broken sessions).

WARNING: Use with extreme caution. This script interacts directly
with the database using the credentials from the .env file.
"""

import os
import sys
from pathlib import Path

# Try to load environment variables from backend/.env
env_path = Path(__file__).parent / "backend" / ".env"
if env_path.exists():
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#"):
                parts = line.split("=", 1)
                if len(parts) == 2:
                    os.environ[parts[0]] = parts[1]

DATABASE_URL = os.environ.get("DATABASE_URL")

if not DATABASE_URL:
    print("[!] DATABASE_URL not found in environment or backend/.env")
    print("[!] Cannot perform emergency database operations.")
    sys.exit(1)

# Ensure SQLAlchemy is available (it should be in backend venv)
try:
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import sessionmaker
except ImportError:
    print("[!] SQLAlchemy not found. Please run this script within the backend virtual environment.")
    print("    Hint: source backend/.venv/bin/activate && python bios_breakglass.py")
    sys.exit(1)

# Fix asyncpg URLs for synchronous breakglass (if needed, use psycopg2 or fallback to asyncpg if we make this async)
# Since this is a simple script, we'll try to use the provided URL directly or adapt it for sync psycopg2
sync_url = DATABASE_URL
if sync_url.startswith("postgresql+asyncpg://"):
    # Attempt to use standard postgresql (psycopg2) for the sync engine
    sync_url = sync_url.replace("postgresql+asyncpg://", "postgresql://")

print(f"🔨 PARETO 2.0 EMERGENCY BREAK-GLASS")
print(f"Connecting to database: {sync_url.split('@')[-1] if '@' in sync_url else 'SQLite'}")

try:
    engine = create_engine(sync_url, echo=False)
    Session = sessionmaker(bind=engine)
    session = Session()

    # 1. Test Connection
    result = session.execute(text("SELECT 1")).scalar()
    if result == 1:
        print("[OK] Database connection successful.")
    else:
        print("[FAIL] Database returned unexpected result.")
        sys.exit(1)

    # 2. Show Active BetterAuth Sessions
    print("\n--- BetterAuth Active Sessions ---")
    try:
        # BetterAuth creates tables without a python model representation in this project.
        # We query them directly via SQL.
        sessions = session.execute(text("SELECT id, user_id, expires_at FROM session WHERE expires_at > NOW() LIMIT 5")).fetchall()
        if not sessions:
            print("No active BetterAuth sessions found.")
        else:
            for s in sessions:
                print(f"Session ID: {s[0][:8]}... | User: {s[1]} | Expires: {s[2]}")

        # Ask if user wants to clear sessions
        if sessions:
            print("\n[!] Do you want to CLEAR ALL active sessions? This will log everyone out.")
            ans = input("Type 'YES' to confirm: ")
            if ans == 'YES':
                session.execute(text("DELETE FROM session"))
                session.commit()
                print("[OK] All BetterAuth sessions cleared successfully.")
            else:
                print("Operation cancelled.")

    except Exception as e:
        print(f"Could not query BetterAuth sessions (tables might not exist yet): {e}")

    # 3. Quick Table Check
    print("\n--- Core Tables Check ---")
    try:
        tables_to_check = ["companies", "user", "user_companies"]
        for table in tables_to_check:
            count = session.execute(text(f"SELECT COUNT(*) FROM {table}")).scalar()
            print(f"Table '{table}': {count} rows")
    except Exception as e:
         print(f"Error checking core tables: {e}")

    session.close()

except Exception as e:
    print(f"\n[!] CRITICAL ERROR connecting to database:")
    print(e)
    sys.exit(1)

print("\nBreak-Glass operations completed. Exiting.")
