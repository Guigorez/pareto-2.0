
import sqlite3

def add_column():
    try:
        conn = sqlite3.connect('pareto_app.db')
        cursor = conn.cursor()
        print("Adding icms_rate column to purchase_ncm_tax...")
        cursor.execute("ALTER TABLE purchase_ncm_tax ADD COLUMN icms_rate REAL DEFAULT 0.0")
        conn.commit()
        print("Column added successfully!")
    except Exception as e:
        print(f"Error: {e}")
    finally:
        conn.close()

if __name__ == "__main__":
    add_column()
