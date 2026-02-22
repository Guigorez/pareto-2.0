
import sqlite3
import os

db_path = os.path.abspath(os.path.join('backend', 'pareto_app.db'))
print(f"Repairing DB at: {db_path}")

def repair():
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    
    # 1. Fix purchase_import_operation.created_at
    print("Repairing purchase_import_operation...")
    try:
        c.execute("PRAGMA table_info(purchase_import_operation)")
        cols = [r[1] for r in c.fetchall()]
        
        if 'created_at' in cols:
            print("  Re-creating created_at...")
            c.execute("ALTER TABLE purchase_import_operation RENAME COLUMN created_at TO created_at_bak")
            c.execute("ALTER TABLE purchase_import_operation ADD COLUMN created_at DATETIME")
            c.execute("UPDATE purchase_import_operation SET created_at = created_at_bak")
            c.execute("ALTER TABLE purchase_import_operation DROP COLUMN created_at_bak")
            
        if 'updated_at' in cols:
            print("  Re-creating updated_at...")
            c.execute("ALTER TABLE purchase_import_operation RENAME COLUMN updated_at TO updated_at_bak")
            c.execute("ALTER TABLE purchase_import_operation ADD COLUMN updated_at DATETIME")
            c.execute("UPDATE purchase_import_operation SET updated_at = updated_at_bak")
            c.execute("ALTER TABLE purchase_import_operation DROP COLUMN updated_at_bak")
    except Exception as e:
        print(f"  Error repairing purchase_import_operation: {e}")

    # 2. Fix user columns (Better Auth uses camelCase)
    print("Repairing user...")
    try:
        c.execute("PRAGMA table_info(user)")
        cols = [r[1] for r in c.fetchall()]
        
        # Ensure 'role' is there
        if 'role' not in cols:
            print("  Adding role to user...")
            c.execute("ALTER TABLE user ADD COLUMN role TEXT DEFAULT 'user'")
            
        # Ensure 'nickname' is there
        if 'nickname' not in cols:
            print("  Adding nickname to user...")
            c.execute("ALTER TABLE user ADD COLUMN nickname TEXT")
    except Exception as e:
        print(f"  Error repairing user: {e}")

    conn.commit()
    conn.close()
    print("Repair complete.")

if __name__ == "__main__":
    repair()
