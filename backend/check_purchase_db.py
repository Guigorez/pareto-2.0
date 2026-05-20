import sqlite3
import os

db_path = 'backend/pareto_app.db'
if not os.path.exists(db_path):
    print(f"DB not found at {db_path}")
    exit(1)

conn = sqlite3.connect(db_path)
cursor = conn.cursor()
cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
tables = cursor.fetchall()
print("Tables:", [t[0] for t in tables])

for table in [t[0] for t in tables if 'purchase' in t[0].lower()]:
    cursor.execute(f"PRAGMA table_info({table})")
    columns = cursor.fetchall()
    print(f"\nTable: {table}")
    for col in columns:
        print(f"  {col[1]} ({col[2]})")
