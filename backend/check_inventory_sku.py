import sqlite3

def check_db(db_name):
    print(f"\n--- {db_name} ---")
    try:
        conn = sqlite3.connect(db_name)
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
        tables = cursor.fetchall()
        print("Tables:", [t[0] for t in tables])
        if ('inventory',) in tables:
            cursor.execute("SELECT material_id, sku, product_name FROM inventory LIMIT 2;")
            rows = cursor.fetchall()
            for row in rows:
                print(f"  inventory row -> material_id: {row[0]}, sku: {row[1]}, name: {row[2]}")
        if ('sales',) in tables:
            cursor.execute("SELECT COUNT(*) FROM sales;")
            print(f"  sales count -> {cursor.fetchone()[0]}")
    except Exception as e:
        print(f"Error: {e}")

check_db('pareto_app.db')
check_db('pareto.db')
