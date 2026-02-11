
import sqlite3
import os

db_path = 'pareto_app.db'
if not os.path.exists(db_path):
    print(f"Database {db_path} not found.")
    exit(1)

conn = sqlite3.connect(db_path)
cursor = conn.cursor()

try:
    # Check 2024
    cursor.execute('SELECT count(*) FROM sales WHERE issue_date LIKE "2024%"')
    count_24 = cursor.fetchone()[0]
    
    # Check 2025
    cursor.execute('SELECT count(*) FROM sales WHERE issue_date LIKE "2025%"')
    count_25 = cursor.fetchone()[0]

    # Check 2026
    cursor.execute('SELECT count(*) FROM sales WHERE issue_date LIKE "2026%"')
    count_26 = cursor.fetchone()[0]

    print(f"2024: {count_24} records")
    print(f"2025: {count_25} records")
    print(f"2026: {count_26} records")

except Exception as e:
    print(f"Error: {e}")
finally:
    conn.close()
