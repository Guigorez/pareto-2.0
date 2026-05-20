import sqlite3
import os

db_path = 'pareto_app.db'
if not os.path.exists(db_path):
    db_path = 'backend/pareto_app.db'

print(f"Using db: {db_path}")
conn = sqlite3.connect(db_path)
cursor = conn.cursor()

# Get table names
cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
tables = [row[0] for row in cursor.fetchall()]

# List active import operations
cursor.execute("SELECT id, name, calculation_mode FROM purchase_import_operation LIMIT 10")
print("\nOperations:")
for row in cursor.fetchall():
    print(f"  ID={row[0]} | Name='{row[1]}' | Mode='{row[2]}'")

# Get purchase orders
cursor.execute("SELECT id, name, operation_id FROM purchase_order LIMIT 10")
print("\nPurchase Orders (Containers):")
for row in cursor.fetchall():
    print(f"  ID={row[0]} | Name='{row[1]}' | OperationID={row[2]}")

# Get some purchase items
cursor.execute("SELECT id, product_name, quantity, unit_fob, order_id FROM purchase_item LIMIT 10")
print("\nPurchase Items:")
for row in cursor.fetchall():
    print(f"  ID={row[0]} | Name='{row[1]}' | Qty={row[2]} | FOB={row[3]} | OrderID={row[4]}")

conn.close()
