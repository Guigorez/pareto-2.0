
import sqlite3
import os

db_path = os.path.abspath(os.path.join('backend', 'pareto_app.db'))
print(f"Migrating DB at: {db_path}")

def migrate():
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    
    tables = ['purchase_import_operation', 'purchase_order', 'purchase_item', 'user']
    
    for table in tables:
        print(f"Checking table: {table}")
        c.execute(f"PRAGMA table_info({table})")
        cols = [r[1] for r in c.fetchall()]
        
        if 'created_at' not in cols and 'createdAt' not in cols:
            print(f"Adding created_at to {table}")
            try:
                c.execute(f"ALTER TABLE {table} ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP")
            except Exception as e:
                print(f"Error adding created_at: {e}")
                
        if 'updated_at' not in cols and 'updatedAt' not in cols:
            print(f"Adding updated_at to {table}")
            try:
                c.execute(f"ALTER TABLE {table} ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP")
            except Exception as e:
                print(f"Error adding updated_at: {e}")

        if table == 'user':
            if 'nickname' not in cols:
                print(f"Adding nickname to user")
                c.execute("ALTER TABLE user ADD COLUMN nickname TEXT")
            if 'avatar_base64' not in cols:
                print(f"Adding avatar_base64 to user")
                c.execute("ALTER TABLE user ADD COLUMN avatar_base64 TEXT")

    conn.commit()
    conn.close()
    print("Migration complete.")

if __name__ == "__main__":
    migrate()
