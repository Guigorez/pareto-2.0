import sqlite3
import os

DB_PATH = "backend/pareto_app.db"  # Adjust if found elsewhere

def migrate_db():
    print(f"🔧 Migrating database at {DB_PATH}...")
    
    if not os.path.exists(DB_PATH):
        print("❌ Database file not found!")
        return

    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Check if columns exist
        cursor.execute("PRAGMA table_info(refunds)")
        columns = [info[1] for info in cursor.fetchall()]
        
        if "product_name" not in columns:
            print("   + Adding column: product_name")
            cursor.execute("ALTER TABLE refunds ADD COLUMN product_name VARCHAR")
        else:
            print("   = Column 'product_name' already exists.")

        if "sku" not in columns:
            print("   + Adding column: sku")
            cursor.execute("ALTER TABLE refunds ADD COLUMN sku VARCHAR")
        else:
            print("   = Column 'sku' already exists.")

        conn.commit()
        conn.close()
        print("✅ Migration complete.")

    except Exception as e:
        print(f"❌ Migration failed: {e}")

if __name__ == "__main__":
    migrate_db()
