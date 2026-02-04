import pyodbc
from dotenv import load_dotenv
import os

load_dotenv()

def find_animo_db():
    conn_str = (
        f"DRIVER={{{os.getenv('DB_DRIVER')}}};"
        f"SERVER={os.getenv('DB_SERVER')};"
        f"DATABASE={os.getenv('DB_NAME')};"
        f"UID={os.getenv('DB_USER')};"
        f"PWD={os.getenv('DB_PASSWORD')}"
    )
    
    try:
        conn = pyodbc.connect(conn_str, timeout=10)
        cursor = conn.cursor()
        
        print("Procurando por bases relacionadas a 'Animo'...")
        cursor.execute("SELECT name FROM master.dbo.sysdatabases WHERE name LIKE '%Animo%'")
        dbs = cursor.fetchall()
        
        if not dbs:
            print("Nenhuma base encontrada com o nome 'Animo'.")
        else:
            print("Bases encontradas:")
            for db in dbs:
                print(f"  ⭐ {db[0]}")
        
        conn.close()
    except Exception as e:
        print(f"Erro: {e}")

if __name__ == "__main__":
    find_animo_db()
