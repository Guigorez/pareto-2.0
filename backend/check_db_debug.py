import sqlite3
import os

def check_db():
    db_path = "pareto_app.db"
    print(f"Checking database at: {os.path.abspath(db_path)}")
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        # Check all tables
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
        tables = cursor.fetchall()
        print(f"Tables: {tables}")
        
        if ('financial_categories',) in tables:
            print("\n--- Table Schema for 'financial_categories' ---")
            cursor.execute("PRAGMA table_info(financial_categories)")
            columns = cursor.fetchall()
            for col in columns:
                print(col)
                
            print("\n--- All Rows in 'financial_categories' ---")
            cursor.execute("SELECT * FROM financial_categories")
            rows = cursor.fetchall()
            if not rows:
                print("No rows found!")
            else:
                for row in rows:
                    print(row)
        else:
            print("\nTable 'financial_categories' does NOT exist!")
            
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    check_db()
