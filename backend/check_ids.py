import pyodbc

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

ids = [416, 417, 418, 419, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493]

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print(f"--- CHECKING {len(ids)} SPECIFIC IDS ---")
    query = f"SELECT CODID, DESCRICAO, COD_INTERNO FROM dbo.MATERIAIS WITH (NOLOCK) WHERE CODID IN ({','.join(map(str, ids))})"
    cursor.execute(query)
    rows = cursor.fetchall()
    for row in rows:
        print(f"ID: {row[0]} | SKU: {row[2]} | Name: {row[1]}")

    conn.close()
except Exception as e:
    print(f"Error: {e}")
