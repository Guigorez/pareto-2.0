import pyodbc

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    # Check exact types from INFORMATION_SCHEMA
    cursor.execute("""
    SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE COLUMN_NAME IN ('CODID', 'MATERIAL_ID', 'PEDIDO', 'COD_INTERNO', 'VLR_CUSTO')
    AND TABLE_NAME IN ('MATERIAIS', 'ESTOQUE_MATERIAIS', 'PEDIDO_MATERIAIS_CLIENTE', 'PEDIDO_MATERIAIS_ITENS_CLIENTE')
    """)
    for row in cursor.fetchall():
        print(f"{row[0]}.{row[1]}: {row[2]} (Size: {row[3]}, Precision: {row[4]})")

    # Check for non-int values in nvarchar columns that might be compared
    cursor.execute("""
    SELECT TOP 5 COD_INTERNO FROM dbo.MATERIAIS 
    WHERE TRY_CAST(COD_INTERNO AS BIGINT) > 2147483647
    """)
    large_skus = cursor.fetchall()
    if large_skus:
        print("\nLarge values in MATERIAIS.COD_INTERNO:")
        for r in large_skus:
            print(r[0])

    conn.close()
except Exception as e:
    print(f"Error: {e}")
