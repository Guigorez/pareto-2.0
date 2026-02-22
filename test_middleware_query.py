
import sqlite3
import os
import time

db_path = os.path.join('backend', 'pareto_app.db')
conn = sqlite3.connect(db_path)
cursor = conn.cursor()

token = "some-token" # doesn't matter for column check
now = int(time.time() * 1000)

print("Testing middleware query...")
query = """
    SELECT u.* 
    FROM user u
    JOIN session s ON s.userId = u.id
    WHERE s.token = ? AND s.expiresAt > ?
"""

try:
    cursor.execute(query, (token, now))
    print("Query executed successfully (even if empty).")
except Exception as e:
    print(f"Query FAILED: {e}")

conn.close()
