
import pymssql

# NOVOON Correct Credentials
server = 'erp.ambarxcall.com.br'
user = 'novoon'
password = 'novo*on1234'
database = 'AmbarNovoOn'

target_date = '2026-03-25'

try:
    print(f"Connecting to {server} / {database} as {user}...")
    conn = pymssql.connect(server=server, user=user, password=password, database=database, login_timeout=15)
    cursor = conn.cursor(as_dict=True)
    
    # Query with approved filter (same as Pareto)
    cancel_filter = """
        AND ISNULL(p.POSICAO, '') NOT LIKE '%CANCEL%'
        AND ISNULL(p.STATUS, '') NOT IN ('Refunded', 'CANCELED', 'CANCELLED', 'RETURNED', 'NotFound', 'TO_CONFIRM')
        AND ISNULL(p.POSICAO_API, '') NOT IN ('CANCELLED', 'REFUNDED')
        AND p.DTCANCELAMENTO IS NULL
        AND ISNULL(p.ETAPA, '') <> 'C'
    """
    
    query = f"""
    SELECT p.PEDIDO, p.DTAPROVACAO, p.DATA, p.STATUS, p.POSICAO, p.POSICAO_API, p.DTCANCELAMENTO, p.ETAPA
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) = '{target_date}'
    """
    
    cursor.execute(query)
    rows = cursor.fetchall()
    conn.close()
    
    print(f"\nERP Total Orders for {target_date}: {len(rows)}")
    for r in rows:
        # Check if it would be filtered
        is_cancelled = (
            'CANCEL' in str(r['POSICAO'] or '').upper() or
            str(r['STATUS'] or '') in ['Refunded', 'CANCELED', 'CANCELLED', 'RETURNED', 'NotFound', 'TO_CONFIRM'] or
            str(r['POSICAO_API'] or '') in ['CANCELLED', 'REFUNDED'] or
            r['DTCANCELAMENTO'] is not None or
            str(r['ETAPA'] or '') == 'C'
        )
        status_mark = "[BLOCKED/CANCELLED]" if is_cancelled else "[APPROVED]"
        print(f"  - {r['PEDIDO']} | Status: {r['STATUS']} | Pos: {r['POSICAO']} | Stage: {r['ETAPA']} {status_mark}")

except Exception as e:
    print(f"Error: {e}")
