import pyodbc

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print("--- MAX DATE IN AMBARANIMOSHOP ---")
    cursor.execute("SELECT MAX(DATA) FROM dbo.PEDIDO_MATERIAIS_CLIENTE")
    print(cursor.fetchone()[0])

    conn.close()
except Exception as e:
    print(f"Error: {e}")
