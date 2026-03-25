import pyodbc

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

skus = [str(i) for i in range(5000, 5021)]

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print(f"--- CHECKING {len(skus)} SKUS IN ERP ---")
    sku_list = ",".join([f"'{s}'" for s in skus])
    query = f"SELECT CODID, DESCRICAO, COD_INTERNO FROM dbo.MATERIAIS WITH (NOLOCK) WHERE COD_INTERNO IN ({sku_list})"
    cursor.execute(query)
    rows = cursor.fetchall()
    for row in rows:
        print(f"ID: {row[0]} | SKU: {row[2]} | Name: {row[1]}")

    conn.close()
except Exception as e:
    print(f"Error: {e}")
