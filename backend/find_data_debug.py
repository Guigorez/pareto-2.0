import sqlite3
import os

def find_data():
    db_path = "pareto_app.db"
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        # Search all tables for 'Despesas Fixas'
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
        tables = cursor.fetchall()
        
        for (table_name,) in tables:
            try:
                cursor.execute(f"SELECT * FROM {table_name}")
                columns = [description[0] for description in cursor.description]
                rows = cursor.fetchall()
                for row in rows:
                    if any('Despesas Fixas' in str(cell) for cell in row):
                        print(f"Found in Table: {table_name} | Row: {row}")
            except:
                pass
            
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    find_data()
