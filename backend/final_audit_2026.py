import pyodbc
import pandas as pd

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
conn_str = f'DRIVER={{SQL Server}};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=30;'

try:
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()
    
    print("--- FINAL ERP AUDIT (JAN 2026) ---")
    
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

    if not materials:
        print("No products found.")
    else:
        # 2. Fetch Costs (No Join)
        print("Fetching costs...")
        ids_str = ",".join(map(str, materials.keys()))
        query_costs = f"SELECT MATERIAL_ID, MAX(VLR_CUSTO) FROM dbo.ESTOQUE_MATERIAIS WITH (NOLOCK) WHERE MATERIAL_ID IN ({ids_str}) GROUP BY MATERIAL_ID"
        cursor.execute(query_costs)
        for row in cursor.fetchall():
            if row[0] in materials:
                materials[row[0]]["COST"] = float(row[1] or 0)

        # 3. Fetch Jan 2026 Sales (Join only PEDIDO tables)
        print("Fetching Jan 2026 sales...")
        # We fetch all sales for Jan 2026 and filter in Python to be absolutely safe
        query_sales = """
        SELECT i.CODID, i.QUANT, p.DATA
        FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) ON i.PEDIDO = p.PEDIDO
        WHERE p.DATA >= '20260101' AND p.DATA <= '20260131'
        AND ISNULL(p.POSICAO, '') NOT LIKE '%CANCEL%'
        """
        cursor.execute(query_sales)
        sales_count = 0
        for row in cursor.fetchall():
            mid = row[0]
            qty = float(row[1] or 0)
            if mid in materials:
                materials[mid]["QTY"] += qty
                sales_count += 1
        print(f"Processed {sales_count} sales items for Novoon products.")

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
        print("\n--- JAN 2026 NOVOON ERP AUDIT RESULTS ---")
        print(df.to_string(index=False))
        print(f"\nGRAND TOTAL ERP CMV: R$ {df['TOTAL_CMV'].sum():,.2f}")
    else:
        print("\nNo sales found for Novoon products in January 2026.")

    conn.close()
except Exception as e:
    print(f"Fatal audit error: {e}")
