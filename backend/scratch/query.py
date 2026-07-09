import sqlite3

conn = sqlite3.connect('../pareto_app.db')
cursor = conn.cursor()

print("Searching by SKU = 5001:")
cursor.execute("SELECT material_id, sku, product_name FROM inventory WHERE sku='5001'")
for row in cursor.fetchall():
    print(row)

print("Searching by material_id = 417:")
cursor.execute("SELECT material_id, sku, product_name FROM inventory WHERE material_id=417")
for row in cursor.fetchall():
    print(row)

print("Searching by product_name LIKE Air Fryer:")
cursor.execute("SELECT material_id, sku, product_name FROM inventory WHERE product_name LIKE '%Air Fryer%'")
for row in cursor.fetchall():
    print(row)
    
conn.close()
