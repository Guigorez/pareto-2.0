import pyodbc

# Connection details
server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

tables = ['MATERIAIS', 'ESTOQUE_MATERIAIS', 'PEDIDO_MATERIAIS_CLIENTE', 'PEDIDO_MATERIAIS_ITENS_CLIENTE']

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    for table in tables:
        print(f"\n--- SCHEMA FOR {table} ---")
        query = f"""
        SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_NAME = '{table}'
        AND (COLUMN_NAME IN ('CODID', 'MATERIAL_ID', 'PEDIDO', 'COD_INTERNO', 'VLR_CUSTO', 'QUANT', 'VLR_UNIT', 'VLR_TOTAL', 'DATA', 'POSICAO'))
        """
        cursor.execute(query)
        rows = cursor.fetchall()
        for row in rows:
            print(f"{row[0]}: {row[1]} ({row[2]})")

    conn.close()
except Exception as e:
    print(f"Error: {e}")
