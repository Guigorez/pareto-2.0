import pyodbc

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    query = """
    SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE COLUMN_NAME IN ('CODID', 'MATERIAL_ID', 'PEDIDO')
    AND TABLE_NAME IN ('MATERIAIS', 'ESTOQUE_MATERIAIS', 'PEDIDO_MATERIAIS_CLIENTE', 'PEDIDO_MATERIAIS_ITENS_CLIENTE')
    """
    cursor.execute(query)
    for row in cursor.fetchall():
        print(f"{row[0]}.{row[1]}: {row[2]}")

    conn.close()
except Exception as e:
    print(f"Error: {e}")
