import pyodbc

server = 'erp.ambarxcall.com.br'
user = 'animoshop'
password = 'animo*shop1234'
conn_str_base = f'DRIVER={{SQL Server}};SERVER={server};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=5;'

try:
    conn = pyodbc.connect(conn_str_base)
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM sys.databases WHERE name LIKE 'Ambar%'")
    dbs = [r[0] for r in cursor.fetchall()]
    conn.close()
    
    print(f"Scanning {len(dbs)} databases for 2026 data...")
    
    for db in dbs:
        try:
            conn = pyodbc.connect(conn_str_base + f"DATABASE={db};")
            cursor = conn.cursor()
            cursor.execute("SELECT TOP 1 DATA FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK) ORDER BY DATA DESC")
            row = cursor.fetchone()
            if row:
                latest_date = row[0]
                print(f"DB: {db} | Latest Date: {latest_date}")
                if latest_date:
                    if str(latest_date).startswith('2026'):
                        print(f"!!! FOUND 2026 DATA IN {db} !!!")
            conn.close()
        except Exception as e:
            # print(f"DB: {db} | Error: {e}")
            pass

except Exception as e:
    print(f"Global Error: {e}")
