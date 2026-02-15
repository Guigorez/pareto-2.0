import sqlite3
import json

def dump_schema():
    conn = sqlite3.connect('pareto_app.db')
    cursor = conn.cursor()
    
    tables = ["purchase_order", "purchase_item", "sales"]
    schema = {}
    
    for table in tables:
        cursor.execute(f"PRAGMA table_info({table})")
        schema[table] = [row[1] for row in cursor.fetchall()]
    
    print(json.dumps(schema, indent=2))
    conn.close()

if __name__ == "__main__":
    dump_schema()
