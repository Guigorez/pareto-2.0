import pyodbc
import pandas as pd
from datetime import datetime, timedelta

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=30;'

def get_chunks(start_date, end_date, days):
    current = start_date
    while current <= end_date:
        chunk_end = min(current + timedelta(days=days-1), end_date)
        yield current, chunk_end
        current = chunk_end + timedelta(days=1)

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print("--- CHUNKED ERP AUDIT (JAN 2026) ---")
    
    # 1. Fetch All Potential Novoon Products
    print("Fetching product list...")
    query_mats = """
    SELECT CODID, DESCRICAO, COD_INTERNO 
    FROM dbo.MATERIAIS WITH (NOLOCK) 
    WHERE (DESCRICAO LIKE '%Novoon%' OR DESCRICAO LIKE '%NOVOON%' OR DESCRICAO LIKE '%Mixer%' OR DESCRICAO LIKE '%Fryer%' OR DESCRICAO LIKE '%Fritadeira%')
    """
    cursor.execute(query_mats)
    materials = {row[0]: {"NAME": row[1], "SKU": row[2], "QTY": 0.0, "COST": 0.0} for row in cursor.fetchall()}
    print(f"Loaded {len(materials)} potential products.")

    if materials:
        # 2. Fetch Costs
        print("Fetching costs...")
        ids_str = ",".join(map(str, materials.keys()))
        query_costs = f"SELECT MATERIAL_ID, MAX(VLR_CUSTO) FROM dbo.ESTOQUE_MATERIAIS WITH (NOLOCK) WHERE MATERIAL_ID IN ({ids_str}) GROUP BY MATERIAL_ID"
        cursor.execute(query_costs)
        for row in cursor.fetchall():
            if row[0] in materials:
                materials[row[0]]["COST"] = float(row[1] or 0)

        # 3. Fetch Jan 2026 Sales in Chunks
        start = datetime(2026, 1, 1)
        end = datetime(2026, 1, 31)
        
        for c_start, c_end in get_chunks(start, end, 5):
            s_str = c_start.strftime('%Y%m%d')
            e_str = c_end.strftime('%Y%m%d')
            print(f"Processing chunk {s_str} to {e_str}...")
            
            query_sales = f"""
            SELECT i.CODID, i.QUANT
            FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
            JOIN dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) ON i.PEDIDO = p.PEDIDO
            WHERE p.DATA >= '{s_str}' AND p.DATA <= '{e_str}'
            AND ISNULL(p.POSICAO, '') NOT LIKE '%CANCEL%'
            """
            try:
                cursor.execute(query_sales)
                rows = cursor.fetchall()
                for row in rows:
                    mid = row[0]
                    qty = float(row[1] or 0)
                    if mid in materials:
                        materials[mid]["QTY"] += qty
            except Exception as ex:
                print(f"Error processing chunk {s_str}-{e_str}: {ex}")

    # 4. Final Aggregation
    results = []
    for mid, data in materials.items():
        if data["QTY"] > 0:
            results.append({
                "CODID": mid,
                "SKU": data["SKU"],
                "NAME": data["NAME"],
                "QTY": data["QTY"],
                "ERP_COST": data["COST"],
                "TOTAL_CMV": data["QTY"] * data["COST"]
            })

    if results:
        df = pd.DataFrame(results)
        print("\n--- FINAL JAN 2026 NOVOON ERP AUDIT RESULTS ---")
        print(df.to_string(index=False))
        print(f"\nGRAND TOTAL ERP CMV: R$ {df['TOTAL_CMV'].sum():,.2f}")
    else:
        print("\nNo sales found for Novoon products in January 2026.")

    conn.close()
except Exception as e:
    print(f"Fatal audit error: {e}")
