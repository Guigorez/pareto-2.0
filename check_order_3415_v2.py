
import pymssql

# NOVOON Correct Credentials
server = 'erp.ambarxcall.com.br'
user = 'novoon'
password = 'novo*on1234'
database = 'AmbarNovoOn'

order_id = 3415

try:
    print(f"Connecting to {server} / {database} as {user}...")
    conn = pymssql.connect(server=server, user=user, password=password, database=database, login_timeout=15)
    cursor = conn.cursor(as_dict=True)
    
    query = f"""
    SELECT 
        p.PEDIDO, p.DTAPROVACAO, p.DATA, p.STATUS, p.POSICAO, p.POSICAO_API, p.DTCANCELAMENTO, p.ETAPA,
        p.SEUPEDIDO, p.INTEGRACAO, p.VLRFRETE
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    WHERE p.PEDIDO = {order_id}
    """
    
    cursor.execute(query)
    row = cursor.fetchone()
    conn.close()
    
    if row:
        print(f"\nOrder {order_id} FOUND:")
        print(row)
        
        # Check why it's filtered
        is_cancelled = (
            'CANCEL' in str(row['POSICAO'] or '').upper() or
            str(row['STATUS'] or '') in ['Refunded', 'CANCELED', 'CANCELLED', 'RETURNED', 'NotFound', 'TO_CONFIRM'] or
            str(row['POSICAO_API'] or '') in ['CANCELLED', 'REFUNDED'] or
            row['DTCANCELAMENTO'] is not None or
            str(row['ETAPA'] or '') == 'C'
        )
        if is_cancelled:
            print(f"Outcome: THIS ORDER IS CANCELLED/BLOCKED and was correctly filtered out by Pareto.")
        else:
            print(f"Outcome: THIS ORDER IS APPROVED. Checking date condition...")
            print(f"COALESCE(DTAPROVACAO, DATA) = {row['DTAPROVACAO'] or row['DATA']}")
    else:
        print(f"\nOrder {order_id} NOT FOUND even in the correct Novoon database.")

except Exception as e:
    print(f"Error: {e}")
