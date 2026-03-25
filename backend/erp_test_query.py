import pyodbc

# Connection details
server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{ODBC Driver 17 for SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print("--- TESTING ESTOQUE_MATERIAIS ---")
    cursor.execute("SELECT TOP 5 MATERIAL_ID, VLR_CUSTO FROM dbo.ESTOQUE_MATERIAIS")
    rows = cursor.fetchall()
    for row in rows:
        print(f"ID: {row[0]} | Cost: {row[1]} | Type: {type(row[1])}")

    print("\n--- TESTING MATERIAIS ---")
    cursor.execute("SELECT TOP 5 CODID, DESCRICAO, COD_INTERNO FROM dbo.MATERIAIS WHERE DESCRICAO LIKE '%Novoon%'")
    rows = cursor.fetchall()
    for row in rows:
        print(f"ID: {row[0]} | Name: {row[1]} | SKU: {row[2]}")

    conn.close()
except Exception as e:
    print(f"Error: {e}")
