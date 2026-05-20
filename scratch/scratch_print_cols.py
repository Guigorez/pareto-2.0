import sqlite3

conn = sqlite3.connect('pareto_app.db')
cursor = conn.cursor()

for t in ['purchase_import_operation', 'purchase_order', 'purchase_item', 'purchase_definitive_cost']:
    cursor.execute(f"PRAGMA table_info({t})")
    print(f"\n=== Table {t} ===")
    for col in cursor.fetchall():
        print(f"  {col[1]} ({col[2]})")
conn.close()
