
import sqlite3
import os

db_path = os.path.abspath(os.path.join('backend', 'pareto_app.db'))
print(f"Migrating DB at: {db_path}")

def migrate():
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    
    # Missing columns for purchase_import_operation
    pio_missing = [
        ('container_type', 'TEXT'),
        ('extra_operational_cost', 'REAL'),
        ('brazil_man_rate', 'REAL')
    ]
    
    print("Syncing purchase_import_operation...")
    c.execute("PRAGMA table_info(purchase_import_operation)")
    existing = {r[1] for r in c.fetchall()}
    for col, ctype in pio_missing:
        if col not in existing:
            print(f"  Adding {col}")
            c.execute(f"ALTER TABLE purchase_import_operation ADD COLUMN {col} {ctype}")

    # Ensure id is INTEGER PRIMARY KEY if somehow missing (unlikely but safe check)
    if 'id' not in existing:
        print("  CRITICAL: id missing in purchase_import_operation?? This shouldn't happen.")
        
    conn.commit()
    conn.close()
    print("Migration complete.")

if __name__ == "__main__":
    migrate()
