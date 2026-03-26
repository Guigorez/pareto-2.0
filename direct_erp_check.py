
import pymssql
import datetime

server = 'erp.ambarxcall.com.br'
user = 'animoshop'
password = 'animo*shop1234'
database = 'AmbarAnimoShop'

target_date = '2026-03-25'

try:
    print(f"Connecting to {server}...")
    conn = pymssql.connect(server=server, user=user, password=password, database=database, login_timeout=15)
    cursor = conn.cursor(as_dict=True)
    
    # Query with approved filter (same as Pareto)
    query_pareto = f"""
    SELECT p.PEDIDO, p.DTAPROVACAO, p.DATA, p.STATUS, p.POSICAO
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) = '{target_date}'
    AND ISNULL(p.POSICAO, '') NOT LIKE '%CANCEL%'
    AND ISNULL(p.STATUS, '') NOT IN ('Refunded', 'CANCELED', 'CANCELLED', 'RETURNED', 'NotFound', 'TO_CONFIRM')
    AND ISNULL(p.POSICAO_API, '') NOT IN ('CANCELLED', 'REFUNDED')
    AND p.DTCANCELAMENTO IS NULL
    AND ISNULL(p.ETAPA, '') <> 'C'
    """
    
    cursor.execute(query_pareto)
    rows_pareto = cursor.fetchall()
    
    # Query WITHOUT status filter (all orders for that day)
    query_all = f"""
    SELECT p.PEDIDO, p.DTAPROVACAO, p.DATA, p.STATUS, p.POSICAO
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) = '{target_date}'
    """
    
    cursor.execute(query_all)
    rows_all = cursor.fetchall()
    
    conn.close()
    
    print(f"\nERP Approved Orders (Filtered): {len(rows_pareto)}")
    for r in rows_pareto:
        print(f"  - {r['PEDIDO']} | Status: {r['STATUS']} | Pos: {r['POSICAO']}")
        
    print(f"\nERP All Orders (Unfiltered): {len(rows_all)}")
    for r in rows_all:
        is_filtered = r['PEDIDO'] not in [x['PEDIDO'] for x in rows_pareto]
        mark = "[FILTERED OUT]" if is_filtered else "[OK]"
        print(f"  - {r['PEDIDO']} | Status: {r['STATUS']} | Pos: {r['POSICAO']} {mark}")

except Exception as e:
    print(f"Error: {e}")
