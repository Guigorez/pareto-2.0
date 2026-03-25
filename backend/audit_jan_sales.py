import pyodbc
import pandas as pd

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=20;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print("--- COMPREHENSIVE JAN 2026 SALES AUDIT ---")
    
    # Query all sales from Jan 2026 that match keywords
    query = """
    SELECT 
        m.CODID,
        m.DESCRICAO,
        m.COD_INTERNO as SKU,
        SUM(i.QUANT) as QTY,
        MAX(i.VLR_UNIT) as AVG_PRICE,
        MAX(e.VLR_CUSTO) as ERP_COST,
        SUM(i.QUANT * ISNULL(e.VLR_CUSTO, 0)) as TOTAL_ERP_CMV
    FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
    JOIN dbo.MATERIAIS m WITH (NOLOCK) ON i.CODID = m.CODID
    JOIN dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) ON i.PEDIDO = p.PEDIDO
    LEFT JOIN dbo.ESTOQUE_MATERIAIS e WITH (NOLOCK) ON i.CODID = e.MATERIAL_ID
    WHERE p.DATA >= '20260101' AND p.DATA <= '20260131'
    AND ISNULL(p.POSICAO, '') NOT LIKE '%CANCEL%'
    AND (m.DESCRICAO LIKE '%Novoon%' OR m.DESCRICAO LIKE '%NOVOON%' OR m.DESCRICAO LIKE '%Mixer%' OR m.DESCRICAO LIKE '%Fryer%' OR m.DESCRICAO LIKE '%Fritadeira%')
    GROUP BY m.CODID, m.DESCRICAO, m.COD_INTERNO
    ORDER BY QTY DESC
    """
    
    print("Running query...")
    df = pd.read_sql(query, conn)
    
    if not df.empty:
        print("\nResults Found:")
        print(df.to_string(index=False))
        print(f"\nTOTAL SALES FOR THESE ITEMS: {df['QTY'].sum()}")
        print(f"TOTAL ERP CMV FOR THESE ITEMS: R$ {df['TOTAL_ERP_CMV'].sum():,.2f}")
    else:
        print("\nNo items matching keywords found in Jan 2026 sales.")

    conn.close()
except Exception as e:
    print(f"Fatal audit error: {e}")
