"""Quick test: can we match padded SKUs using TRIM in SQLite?"""
import sqlite3

DB_PATH = r"C:\Users\clara\OneDrive\Documentos\Pareto ERP\backend\pareto_app.db"
conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

# Get one SKU
cursor.execute("SELECT DISTINCT product_sku FROM ad_spend LIMIT 5")
skus = cursor.fetchall()
print("Raw SKUs from DB:")
for (sku,) in skus:
    print(f"  repr={repr(sku)}, len={len(sku)}")

if skus:
    raw_sku = skus[0][0]
    trimmed = raw_sku.strip()
    
    # Test exact match (WILL FAIL if padded)
    cursor.execute("SELECT COUNT(*) FROM ad_spend WHERE product_sku = ?", (trimmed,))
    exact_count = cursor.fetchone()[0]
    print(f"\nExact match for '{trimmed}': {exact_count} records")
    
    # Test TRIM match (SHOULD WORK)
    cursor.execute("SELECT COUNT(*) FROM ad_spend WHERE TRIM(product_sku) = ?", (trimmed,))
    trim_count = cursor.fetchone()[0]
    print(f"TRIM match for '{trimmed}': {trim_count} records")
    
    print(f"\n>>> TRIM fix would find {trim_count} vs exact {exact_count} records")
    print(f">>> Fix is {'NEEDED' if trim_count > exact_count else 'NOT needed (SKUs not padded)'}")

conn.close()
