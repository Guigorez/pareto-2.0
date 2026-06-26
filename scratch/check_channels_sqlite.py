import sqlite3
import os

def main():
    db_path = "pareto_app.db"
    if not os.path.exists(db_path):
        print("Database not found!")
        return
        
    print(f"Using database: {db_path}")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # 1. Let's query app_config
    cursor.execute("SELECT key, value FROM app_config;")
    configs = cursor.fetchall()
    print("Configs in app_config:")
    for k, v in configs:
        print(f"  {k}: {v}")
        
    # 2. Let's query distinct marketplace from marketplace_sales_records
    try:
        cursor.execute("SELECT DISTINCT marketplace FROM marketplace_sales_records;")
        marketplaces = [row[0] for row in cursor.fetchall()]
        print("Distinct marketplaces in marketplace_sales_records:", marketplaces)
    except Exception as e:
        print("Error querying marketplace_sales_records:", e)

    # 3. Let's query distinct channel from sales (just in case)
    try:
        cursor.execute("SELECT DISTINCT channel FROM sales;")
        channels = [row[0] for row in cursor.fetchall()]
        print("Distinct channels in sales:", channels)
    except Exception as e:
        print("Error querying sales:", e)

    conn.close()

if __name__ == '__main__':
    main()
