import pyodbc

# Connection details
server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

queries = [
    "SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'MATERIAIS' AND COLUMN_NAME = 'CODID'",
    "SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'ESTOQUE_MATERIAIS' AND COLUMN_NAME = 'MATERIAL_ID'",
    "SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'PEDIDO_MATERIAIS_CLIENTE' AND COLUMN_NAME = 'PEDIDO'",
    "SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'PEDIDO_MATERIAIS_ITENS_CLIENTE' AND COLUMN_NAME = 'PEDIDO'",
    "SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'PEDIDO_MATERIAIS_ITENS_CLIENTE' AND COLUMN_NAME = 'CODID'",
    "SELECT TOP 1 CODID FROM dbo.MATERIAIS WHERE TRY_CAST(CODID AS BIGINT) IS NULL AND CODID IS NOT NULL"
]

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    for q in queries:
        print(f"\nQuery: {q}")
        try:
            cursor.execute(q)
            rows = cursor.fetchall()
            for row in rows:
                print(row)
        except Exception as qe:
            print(f"Query error: {qe}")

    conn.close()
except Exception as e:
    print(f"Error: {e}")
