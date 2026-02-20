import sqlite3

db_path = 'pareto_app.db'
conn = sqlite3.connect(db_path)
c = conn.cursor()

print("Cleaning inventory table SKUs...")
c.execute("UPDATE inventory SET sku = TRIM(sku) WHERE sku IS NOT NULL")
print(f"Rows affected: {c.rowcount}")

print("Cleaning goal_products Table (target_volume=0 and SKUs)...")
# Delete the corrupted goal products since they have volume 0 and no data
c.execute("DELETE FROM goal_products WHERE target_volume = 0 AND weekly_config = '[]'")
print(f"Corrupted Goal Products deleted: {c.rowcount}")

c.execute("UPDATE goal_products SET product_code = TRIM(product_code) WHERE product_code IS NOT NULL")
print(f"Goal Products SKUs trimmed: {c.rowcount}")

conn.commit()
conn.close()

print("Database cleaned up successfully.")
