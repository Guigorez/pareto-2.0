import pyodbc

server = 'erp.ambarxcall.com.br'
database = 'AmbarNovoOne'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print("--- LATEST 20 SALES IN AMBARNOVOONE ---")
    query = """
    SELECT TOP 20 
        p.PEDIDO, 
        p.DATA, 
        m.DESCRICAO, 
        i.QUANT,
        p.POSICAO
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
    JOIN dbo.MATERIAIS m WITH (NOLOCK) ON i.CODID = m.CODID
    ORDER BY p.DATA DESC
    """
    cursor.execute(query)
    for row in cursor.fetchall():
        print(row)

    conn.close()
except Exception as e:
    print(f"Error: {e}")
