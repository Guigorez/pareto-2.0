import sqlite3
import os

def main():
    print("--- CHECKING SQLITE PARETO_APP.DB FOR NOVOON COSTS ---")
    db_path = 'pareto_app.db'
    if not os.path.exists(db_path):
        print(f"Error: {db_path} not found.")
        return
        
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # Check if there is an inventory table
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='inventory'")
    if not cursor.fetchone():
        print("No inventory table in SQLite pareto_app.db")
        conn.close()
        return
        
    # Check total items for company_id = 2
    cursor.execute("SELECT count(*) FROM inventory WHERE company_id = 2")
    count = cursor.fetchone()[0]
    print(f"Total inventory items in SQLite for Novoon (company_id=2): {count}")
    
    if count > 0:
        cursor.execute("SELECT sku, product_name, cost_price FROM inventory WHERE company_id = 2 ORDER BY sku")
        rows = cursor.fetchall()
        for r in rows:
            print(f"SKU: {r[0]} | Name: {r[1]} | Current Cost: {r[2]}")
            
    conn.close()

if __name__ == "__main__":
    main()
