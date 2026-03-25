import pyodbc

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    # Identify which column contains '100411100508'
    tables = [
        ('MATERIAIS', ['CODID', 'COD_INTERNO']),
        ('ESTOQUE_MATERIAIS', ['MATERIAL_ID']),
        ('PEDIDO_MATERIAIS_CLIENTE', ['PEDIDO']),
        ('PEDIDO_MATERIAIS_ITENS_CLIENTE', ['PEDIDO', 'CODID'])
    ]
    
    for table, cols in tables:
        print(f"\nSearching in {table}...")
        for col in cols:
            try:
                # Use string comparison to find the bad value
                query = f"SELECT TOP 1 {col} FROM dbo.{table} WHERE CAST({col} AS NVARCHAR(MAX)) = '100411100508'"
                cursor.execute(query)
                row = cursor.fetchone()
                if row:
                    print(f"FOUND in {table}.{col}: {row[0]}")
                    # Check the actual column metadata
                    cursor.execute(f"SELECT TOP 1 {col} FROM dbo.{table}")
                    print(f"Metadata Type: {cursor.description[0][1]}")
            except Exception as e:
                print(f"Error searching {col} in {table}: {e}")

    conn.close()
except Exception as e:
    print(f"Error: {e}")
