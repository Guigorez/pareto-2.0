import sqlite3
import os

def check():
    db_path = "pareto_app.db"
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        cursor.execute("SELECT * FROM financial_categories")
        rows = cursor.fetchall()
        print(f"Categories found in {db_path}: {len(rows)}")
        for row in rows:
            print(row)
            
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    check()
