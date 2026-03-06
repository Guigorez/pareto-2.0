import sqlite3
import os

def check_postings():
    db_path = "pareto_app.db"
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        print("--- Distinct Categories in 'financial_postings' ---")
        cursor.execute("SELECT DISTINCT category FROM financial_postings")
        rows = cursor.fetchall()
        for row in rows:
            print(row)
            
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    check_postings()
