import sqlite3
import os

db_path = 'pareto_app.db'
if not os.path.exists(db_path):
    print(f"Database {db_path} not found")
    exit(1)

conn = sqlite3.connect(db_path)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

query = "SELECT product_name, pis_value, cofins_value, icms_value, quantity, sale_price FROM purchase_item WHERE order_id=20"
cur.execute(query)
rows = cur.fetchall()

for row in rows:
    print(f"Product: {row['product_name']}")
    print(f"  PIS_VALUE: {row['pis_value']}")
    print(f"  COFINS_VALUE: {row['cofins_value']}")
    print(f"  ICMS_VALUE: {row['icms_value']}")
    print(f"  Quantity: {row['quantity']}")
    print(f"  Sale Price: {row['sale_price']}")
    
    total_pis_cofins = (row['pis_value'] or 0) + (row['cofins_value'] or 0)
    per_unit_pc = total_pis_cofins / row['quantity'] if row['quantity'] else 0
    print(f"  (PIS+COFINS)/QTT: {per_unit_pc}")
    
    per_unit_icms = (row['icms_value'] or 0) / row['quantity'] if row['quantity'] else 0
    print(f"  ICMS/QTT: {per_unit_icms}")
    
    # Check Frete Interno formula: (Sale Price * 6%) * 9.25%
    frete_int = (row['sale_price'] * 0.06) * 0.0925
    print(f"  Calc Frete Interno: {frete_int}")

conn.close()
