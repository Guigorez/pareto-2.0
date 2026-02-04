import os
from sqlalchemy import create_engine, text
from urllib.parse import quote_plus
from dotenv import load_dotenv

# Carrega as variáveis do arquivo .env
load_dotenv()

def check_db():
    server = os.getenv("DB_SERVER")
    user = os.getenv("DB_USER")
    password = os.getenv("DB_PASSWORD")
    db = os.getenv("DB_NAME")
    driver = os.getenv("DB_DRIVER")

    print(f"=== Iniciando Verificação de Banco de Dados ===")
    print(f"Servidor: {server}")
    print(f"Usuário: {user}")
    print(f"Banco: {db}")
    print(f"Driver: {driver}")

    # Construindo a string de conexão ODBC para o pyodbc
    # Adicionando TrustServerCertificate=yes crucial para conexões remotas seguras
    connection_string = (
        f"DRIVER={{{driver}}};"
        f"SERVER={server};"
        f"DATABASE={db};"
        f"UID={user};"
        f"PWD={password};"
        "TrustServerCertificate=yes;"
    )

    # URL do SQLAlchemy para mssql+pyodbc
    # O uso de quote_plus é necessário para lidar com caracteres especiais na string de conexão
    url = f"mssql+pyodbc:///?odbc_connect={quote_plus(connection_string)}"

    try:
        # Criando o engine do SQLAlchemy
        engine = create_engine(url)
        
        # Tentando conectar e executar a query
        with engine.connect() as connection:
            print("\n✅ Conexão bem sucedida!")
            
            print("\nListando nomes dos bancos de dados (sys.databases):")
            result = connection.execute(text("SELECT name FROM sys.databases;"))
            
            for row in result:
                print(f"  - {row[0]}")
                
    except Exception as e:
        print("\n❌ Falha na conexão!")
        print(f"\nErro detalhado para debug:")
        print("-" * 30)
        print(str(e))
        print("-" * 30)

if __name__ == "__main__":
    check_db()
