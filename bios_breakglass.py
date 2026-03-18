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

# For breakglass, try adapting to standard psycopg2. If it's unavailable, fallback to pg8000 which is more easily pip installable
sync_url = DATABASE_URL
if sync_url.startswith("postgresql+asyncpg://"):
    try:
        import psycopg2
        sync_url = sync_url.replace("postgresql+asyncpg://", "postgresql://")
    except ImportError:
        sync_url = sync_url.replace("postgresql+asyncpg://", "postgresql+pg8000://")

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

    # 2. Quick Table Check
    print("\n--- Core Tables Check ---")
    try:
        tables_to_check = ["companies", "user", "user_companies"]
        for table in tables_to_check:
            count = session.execute(text(f"SELECT COUNT(*) FROM {table}")).scalar()
            print(f"Table '{table}': {count} rows")
    except Exception as e:
         print(f"Error checking core tables: {e}")
         session.rollback()

    # 3. PostgreSQL Slow Query Monitor (APM / Diagnostics)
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
