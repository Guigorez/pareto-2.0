import sqlite3

conn = sqlite3.connect('pareto_app.db')
cursor = conn.cursor()

cursor.execute("PRAGMA table_info(purchase_ncm_tax)")
print("=== Table purchase_ncm_tax ===")
for col in cursor.fetchall():
    print(f"  {col[1]} ({col[2]})")
conn.close()
