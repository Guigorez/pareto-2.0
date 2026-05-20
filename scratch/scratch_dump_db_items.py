import sqlite3

conn = sqlite3.connect('pareto_app.db')
cursor = conn.cursor()

# Get all operations, orders, and items
cursor.execute("""
    SELECT 
        op.id AS op_id, op.name AS op_name, 
        po.id AS order_id, po.name AS order_name, 
        pi.id AS item_id, pi.product_name, pi.quantity, pi.unit_fob, pi.ii_tax_rate, pi.margin_no_difal_percent
    FROM purchase_item pi
    JOIN purchase_order po ON pi.order_id = po.id
    LEFT JOIN purchase_import_operation op ON po.operation_id = op.id
""")
rows = cursor.fetchall()
print("=== DB PURCHASE ITEMS ===")
for r in rows:
    print(f"OpID={r[0]} ('{r[1]}') | OrdID={r[2]} ('{r[3]}') | ItemID={r[4]} | Name='{r[5]}' | Qty={r[6]} | FOB={r[7]} | II={r[8]} | MC_NoDifal={r[9]}")

conn.close()
