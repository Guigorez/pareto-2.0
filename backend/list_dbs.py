import pyodbc

server = 'erp.ambarxcall.com.br'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print("--- ALL DATABASES ---")
    cursor.execute("SELECT name FROM sys.databases WHERE name NOT IN ('master', 'tempdb', 'model', 'msdb')")
    for row in cursor.fetchall():
        print(row[0])

    conn.close()
except Exception as e:
    print(f"Error: {e}")
