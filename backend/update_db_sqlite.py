import sqlite3
import os

db_path = os.path.abspath(os.path.join(os.path.dirname(__file__), 'pareto_app.db'))
print(f"Migrating DB at: {db_path}")

def migrate():
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    table = 'purchase_import_operation'
    
    print(f"Checking table: {table}")
    c.execute(f"PRAGMA table_info({table})")
    cols = [r[1] for r in c.fetchall()]
    
    if 'financeiro_pct_primeiro' not in cols:
        print(f"Adding financeiro_pct_primeiro to {table}")
        try:
            c.execute(f"ALTER TABLE {table} ADD COLUMN financeiro_pct_primeiro FLOAT DEFAULT 100.0")
        except Exception as e:
            print(f"Error adding financeiro_pct_primeiro: {e}")
            
    if 'financeiro_pct_segundo' not in cols:
        print(f"Adding financeiro_pct_segundo to {table}")
        try:
            c.execute(f"ALTER TABLE {table} ADD COLUMN financeiro_pct_segundo FLOAT DEFAULT 0.0")
        except Exception as e:
            print(f"Error adding financeiro_pct_segundo: {e}")

    conn.commit()
    conn.close()
    print("Migration complete.")

if __name__ == "__main__":
    migrate()
