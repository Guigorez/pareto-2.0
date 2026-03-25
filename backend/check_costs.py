import sqlite3
import os

db_path = 'local_cache.db'
if not os.path.exists(db_path):
    print(f"Error: {db_path} not found.")
    exit(1)

conn = sqlite3.connect(db_path)
cursor = conn.cursor()

# Check for Air Fryer
print("--- Air Fryer Check ---")
cursor.execute("SELECT material_id, product_name, sku, cost_price FROM inventory WHERE product_name LIKE '%Air Fryer%'")
rows = cursor.fetchall()
if not rows:
    print("No Air Fryer found specifically. Listing some products with zero cost:")
    cursor.execute("SELECT material_id, product_name, sku, cost_price FROM inventory WHERE cost_price = 0 LIMIT 10")
    rows = cursor.fetchall()

for row in rows:
    print(f"ID: {row[0]} | Name: {row[1]} | SKU: {row[2]} | Cost: {row[3]}")

conn.close()
