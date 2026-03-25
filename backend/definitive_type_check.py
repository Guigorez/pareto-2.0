import pyodbc

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    tables_cols = [
        ('MATERIAIS', 'CODID'),
        ('ESTOQUE_MATERIAIS', 'MATERIAL_ID'),
        ('PEDIDO_MATERIAIS_ITENS_CLIENTE', 'CODID'),
        ('PEDIDO_MATERIAIS_ITENS_CLIENTE', 'PEDIDO'),
        ('PEDIDO_MATERIAIS_CLIENTE', 'PEDIDO')
    ]
    
    for table, col in tables_cols:
        print(f"\n--- {table}.{col} ---")
        try:
            cursor.execute(f"SELECT TOP 1 {col} FROM dbo.{table} WITH (NOLOCK)")
            desc = cursor.description[0]
            print(f"Cursor Description Type: {desc[1]}") # Type code
            row = cursor.fetchone()
            if row:
                print(f"Sample Value: {row[0]} | Python Type: {type(row[0])}")
        except Exception as e:
            print(f"Error checking {table}.{col}: {e}")

    conn.close()
except Exception as e:
    print(f"Fatal error: {e}")
