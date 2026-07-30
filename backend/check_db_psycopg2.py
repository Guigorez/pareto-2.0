import json
import psycopg2
from decimal import Decimal

conn = psycopg2.connect("dbname=pareto user=postgres password=postgres host=localhost port=5432")
cur = conn.cursor()

# Get latest operation
cur.execute("SELECT id, name, calculation_mode FROM purchase_import_operations ORDER BY id DESC LIMIT 1;")
op = cur.fetchone()
if op:
    print(f"Operation ID: {op[0]}, Name: {op[1]}, Mode: {op[2]}")
    
    # Check definitive costs
    cur.execute("SELECT * FROM purchase_operation_definitive_costs WHERE operation_id = %s;", (op[0],))
    def_costs = cur.fetchone()
    if def_costs:
        print("Definitive Cost Exists:", def_costs)
    else:
        print("No Definitive Cost found for this operation.")
    
    # Check items
    cur.execute("SELECT product_name, unit_import_cost, final_total_cost, margin_no_difal_percent FROM purchase_items WHERE operation_id = %s LIMIT 2;", (op[0],))
    items = cur.fetchall()
    for i in items:
        print(f"Item: {i[0]}, Unit Import Cost: {i[1]}, Final Total Cost: {i[2]}, MC%: {i[3]}")
    
conn.close()
