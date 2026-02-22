
import sqlite3
import os

db_path = os.path.abspath(os.path.join('backend', 'pareto_app.db'))
print(f"Migrating DB at: {db_path}")

def migrate():
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    
    tables_to_dates = ['purchase_import_operation', 'purchase_order', 'purchase_item', 'user', 'session']
    
    for table in tables_to_dates:
        print(f"Checking table: {table}")
        try:
            c.execute(f"PRAGMA table_info({table})")
            cols = [r[1] for r in c.fetchall()]
            if not cols:
                print(f"Table {table} not found.")
                continue
                
            if 'created_at' not in cols and 'createdAt' not in cols:
                print(f"Adding created_at to {table}")
                c.execute(f"ALTER TABLE {table} ADD COLUMN created_at DATETIME")
                
            if 'updated_at' not in cols and 'updatedAt' not in cols:
                print(f"Adding updated_at to {table}")
                c.execute(f"ALTER TABLE {table} ADD COLUMN updated_at DATETIME")
                
            if table == 'user':
                if 'nickname' not in cols:
                    print(f"Adding nickname to user")
                    c.execute("ALTER TABLE user ADD COLUMN nickname TEXT")
                if 'avatar_base64' not in cols:
                    print(f"Adding avatar_base64 to user")
                    c.execute("ALTER TABLE user ADD COLUMN avatar_base64 TEXT")
                if 'role' not in cols:
                    print(f"Adding role to user")
                    c.execute("ALTER TABLE user ADD COLUMN role TEXT DEFAULT 'user'")
        except Exception as e:
            print(f"Error migrating {table}: {e}")

    conn.commit()
    conn.close()
    print("Migration complete.")

if __name__ == "__main__":
    migrate()
