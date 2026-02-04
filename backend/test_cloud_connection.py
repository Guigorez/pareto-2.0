import pyodbc
from dotenv import load_dotenv
import os

load_dotenv()

def test_connection():
    print("=== Testando Conexão com erp.ambarxcall.com.br ===")
    
    conn_str = (
        f"DRIVER={{{os.getenv('DB_DRIVER')}}};"
        f"SERVER={os.getenv('DB_SERVER')};"
        f"DATABASE={os.getenv('DB_NAME')};"
        f"UID={os.getenv('DB_USER')};"
        f"PWD={os.getenv('DB_PASSWORD')}"
    )
    
    try:
        print(f"Tentando conectar ao servidor...")
        conn = pyodbc.connect(conn_str, timeout=10)
        print("✅ CONEXÃO ESTABELECIDA COM SUCESSO!")
        
        cursor = conn.cursor()
        print("\nListando bancos de dados disponíveis:")
        cursor.execute("SELECT name FROM master.dbo.sysdatabases WHERE name NOT IN ('master', 'model', 'msdb', 'tempdb')")
        dbs = cursor.fetchall()
        
        if not dbs:
            print("Nenhuma base de dados de usuário encontrada além das do sistema.")
        else:
            for db in dbs:
                print(f"  - {db[0]}")
        
        conn.close()
    except Exception as e:
        print(f"❌ FALHA NA CONEXÃO: {e}")

if __name__ == "__main__":
    test_connection()
