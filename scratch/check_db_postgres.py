import psycopg2
import os

def main():
    db_url = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
    print("Connecting to PostgreSQL...")
    conn = psycopg2.connect(db_url)
    cursor = conn.cursor()
    
    # Query app_config
    try:
        cursor.execute("SELECT key, value FROM app_config WHERE key LIKE 'marketplace_%';")
        configs = cursor.fetchall()
        print("Marketplace configs in app_config:")
        for k, v in configs:
            print(f"  {k}: {v}")
    except Exception as e:
        print("Error querying app_config:", e)
        conn.rollback()

    # Query distinct marketplaces from marketplace_sales_records
    try:
        cursor.execute("SELECT DISTINCT marketplace FROM marketplace_sales_records;")
        marketplaces = [row[0] for row in cursor.fetchall()]
        print("Distinct marketplaces in marketplace_sales_records:", marketplaces)
    except Exception as e:
        print("Error querying marketplace_sales_records:", e)
        conn.rollback()

    # Query distinct channels from sales
    try:
        cursor.execute("SELECT DISTINCT channel FROM sales;")
        channels = [row[0] for row in cursor.fetchall()]
        print("Distinct channels in sales:", channels)
    except Exception as e:
        print("Error querying sales:", e)
        conn.rollback()

    cursor.close()
    conn.close()

if __name__ == '__main__':
    main()
