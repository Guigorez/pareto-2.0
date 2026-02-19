import sqlite3
import os
import sys

db_path = "c:/Users/MatheusSampaio/Documents/Pareto 2.0/backend/pareto_app.db"

print(f"Checking database: {db_path}")

if not os.path.exists(db_path):
    print("Error: Database file does not exist.")
    sys.exit(1)

try:
    # Try to open in exclusive mode to see if it's locked
    conn = sqlite3.connect(db_path, timeout=1)
    cursor = conn.cursor()
    cursor.execute("PRAGMA journal_mode;")
    print(f"Journal mode: {cursor.fetchone()[0]}")
    
    # Try a simple write (in a transaction that we'll rollback)
    cursor.execute("BEGIN EXCLUSIVE;")
    print("Successfully acquired EXCLUSIVE lock.")
    conn.rollback()
    conn.close()
    print("Database is NOT locked by another process.")
except sqlite3.OperationalError as e:
    print(f"DATABASE IS LOCKED: {e}")
except Exception as e:
    print(f"An unexpected error occurred: {e}")
