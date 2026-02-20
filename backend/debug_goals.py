import sqlite3
import glob, os

# Check all .db files
for db_file in glob.glob("*.db"):
    print(f"\n{'='*60}")
    print(f"DB FILE: {db_file}")
    print(f"{'='*60}")
    
    try:
        conn = sqlite3.connect(db_file)
        c = conn.cursor()
        
        # List tables
        c.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        tables = [r[0] for r in c.fetchall()]
        print(f"Tables: {tables}")
        
        if "inventory" in tables:
            print("\n--- INVENTORY ---")
            c.execute("SELECT COUNT(*) FROM inventory")
            print(f"  Total: {c.fetchone()[0]}")
            c.execute("SELECT COUNT(*) FROM inventory WHERE sku IS NULL OR sku = ''")
            print(f"  NULL/empty SKU: {c.fetchone()[0]}")
            c.execute("SELECT COUNT(*) FROM inventory WHERE sku IS NOT NULL AND sku != ''")
            print(f"  Valid SKU: {c.fetchone()[0]}")
            c.execute("SELECT material_id, substr(product_name,1,40), sku FROM inventory LIMIT 8")
            for r in c.fetchall():
                print(f"    mid={r[0]}, name='{r[1]}', sku='{r[2]}'")
        
        if "smart_goals" in tables:
            print("\n--- SMART GOALS ---")
            c.execute("SELECT * FROM smart_goals")
            for g in c.fetchall():
                print(f"  {g}")
        
        if "goal_products" in tables:
            print("\n--- GOAL PRODUCTS ---")
            c.execute("SELECT goal_id, product_code, substr(product_name,1,30), target_volume FROM goal_products LIMIT 10")
            for p in c.fetchall():
                print(f"  goal_id={p[0]}, code='{p[1]}', name='{p[2]}', vol={p[3]}")

        conn.close()
    except Exception as e:
        print(f"  ERROR: {e}")
