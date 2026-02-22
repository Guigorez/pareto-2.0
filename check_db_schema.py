
import sqlite3
import os

db_path = os.path.abspath(os.path.join('backend', 'pareto_app.db'))
print(f"Checking DB: {db_path}")

def check():
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    
    tables = ['purchase_import_operation', 'purchase_order', 'purchase_item', 'user', 'session']
    
    for table in tables:
        print(f"\nTable: {table}")
        try:
            c.execute(f"PRAGMA table_info({table})")
            cols = c.fetchall()
            if not cols:
                print("  (Table NOT found)")
            for col in cols:
                print(f"  - {col[1]} ({col[2]})")
        except Exception as e:
            print(f"  Error: {e}")
            
    conn.close()

if __name__ == "__main__":
    check()
