import sqlite3

db_path = 'pareto.db'
conn = sqlite3.connect(db_path)
cursor = conn.cursor()

try:
    cursor.execute('ALTER TABLE purchase_item ADD COLUMN is_spare_part BOOLEAN DEFAULT 0')
    print("Added is_spare_part")
except Exception as e:
    print(f"Error adding is_spare_part: {e}")

try:
    cursor.execute('ALTER TABLE purchase_item ADD COLUMN spare_parts_json TEXT')
    print("Added spare_parts_json")
except Exception as e:
    print(f"Error adding spare_parts_json: {e}")

conn.commit()
conn.close()
