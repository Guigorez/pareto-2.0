import pyodbc
from dotenv import load_dotenv
import os

def discover_databases():
    print("--- Iniciando Descoberta de Bancos de Dados SQL Server ---")
    
    # Drivers comuns
    drivers = [driver for driver in pyodbc.drivers() if 'SQL Server' in driver]
    print(f"Drivers ODBC encontrados: {drivers}")
    
    if not drivers:
        print("ERRO: Nenhum driver ODBC para SQL Server encontrado. Instale o 'ODBC Driver 17 for SQL Server'.")
        return

    # Servidores comuns para testar
    servers = [
        'localhost',
        '127.0.0.1',
        r'localhost\SQLEXPRESS',
        r'.\SQLEXPRESS',
        os.getenv('DB_SERVER', 'localhost')
    ]
    
    # Remover duplicatas mantendo a ordem
    servers = list(dict.fromkeys(servers))

    connected = False
    
    for server in servers:
        print(f"\nTentando conectar em: {server}...")
        
        # Tenta com autenticação Windows (Trusted_Connection=yes)
        # E autenticação SQL se fornecida
        connection_strings = [
            f"DRIVER={drivers[0]};SERVER={server};Trusted_Connection=yes;",
        ]
        
        for conn_str in connection_strings:
            try:
                print(f"  ConnectionString: {conn_str}")
                conn = pyodbc.connect(conn_str, timeout=5)
                cursor = conn.cursor()
                
                print(f"  ✅ SUCESSO! Conectado a {server}")
                print("  Listando bancos de dados:")
                
                cursor.execute("SELECT name FROM master.dbo.sysdatabases")
                databases = cursor.fetchall()
                
                for db in databases:
                    print(f"    - {db[0]}")
                
                connected = True
                conn.close()
                break # Sai do loop de connection strings se funcionar
                
            except Exception as e:
                print(f"  ❌ Falha: {e}")
        
        if connected:
            break # Se conectou em um servidor, podemos parar (ou continuar se quisermos achar todos)

    if not connected:
        print("\n❌ Não foi possível conectar a nenhuma instância local comum do SQL Server.")
        print("Verifique se o serviço SQL Server está rodando e se o protocolo TCP/IP está habilitado.")

if __name__ == "__main__":
    discover_databases()
