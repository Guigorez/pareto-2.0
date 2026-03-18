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
         session.rollback()

    # 4. PostgreSQL Slow Query Monitor (APM / Diagnostics)
    if "postgres" in sync_url:
        print("\n--- PostgreSQL Slow Query Monitor ---")
        try:
            # Query pg_stat_statements for top 5 slowest queries by average execution time
            slow_query_sql = text("""
                SELECT substring(query, 1, 80) AS short_query,
                       calls,
                       round((total_exec_time / calls)::numeric, 2) AS avg_time_ms,
                       round((total_exec_time / 1000 / 60)::numeric, 2) AS total_time_min
                FROM pg_stat_statements
                ORDER BY avg_time_ms DESC
                LIMIT 5;
            """)
            slow_queries = session.execute(slow_query_sql).fetchall()

            if not slow_queries:
                print("No query statistics found. Your database might be brand new.")
            else:
                print(f"{'Avg Time (ms)':<15} | {'Calls':<8} | {'Query (Truncated)'}")
                print("-" * 70)
                for q in slow_queries:
                    print(f"{q[2]:<15.2f} | {q[1]:<8} | {q[0]}...")

            print("\n[Tip] If this fails, enable the extension as superuser: CREATE EXTENSION pg_stat_statements;")

        except Exception as e:
            session.rollback()
            print(f"[!] Could not read slow queries: pg_stat_statements extension might not be enabled.")
            print(f"    Error: {str(e).splitlines()[0]}")
            print(f"    -> Run 'CREATE EXTENSION pg_stat_statements;' as a superuser in your DB to enable this feature.")

    session.close()

except Exception as e:
    print(f"\n[!] CRITICAL ERROR connecting to database:")
    print(e)
    sys.exit(1)

print("\nBreak-Glass operations completed. Exiting.")
