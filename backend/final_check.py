import pyodbc

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print("--- NOVOON COSTS IN ERP ---")
    query = """
    SELECT m.CODID, m.DESCRICAO, m.COD_INTERNO, e.VLR_CUSTO 
    FROM dbo.MATERIAIS m WITH (NOLOCK)
    LEFT JOIN dbo.ESTOQUE_MATERIAIS e WITH (NOLOCK) ON m.CODID = e.MATERIAL_ID
    WHERE m.DESCRICAO LIKE '%Novoon%' OR m.DESCRICAO LIKE '%NOVOON%'
    """
    cursor.execute(query)
    rows = cursor.fetchall()
    for row in rows:
        print(f"ID: {row[0]} | SKU: {row[2]} | Cost: {row[3]} | Name: {row[1]}")

    conn.close()
except Exception as e:
    print(f"Error: {e}")
