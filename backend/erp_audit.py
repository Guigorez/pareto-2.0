import pyodbc
import pandas as pd
import os

# Connection details
# NOTE: Using hardcoded values for the audit script for speed, normally would use .env
server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'
# Try common drivers
drivers = ['{ODBC Driver 17 for SQL Server}', '{SQL Server}']
conn = None

for drv in drivers:
    try:
        conn_str = f'DRIVER={drv};SERVER={server};DATABASE={database};UID={user};PWD={password};TrustServerCertificate=yes;Login Timeout=10;'
        conn = pyodbc.connect(conn_str)
        print(f"Connected using {drv}")
        break
    except Exception as e:
        print(f"Failed with {drv}: {e}")

if not conn:
    print("Could not connect to ERP SQL Server.")
    exit(1)

try:
    cursor = conn.cursor()
    
    # 1. Fetch Novoon IDs by SKU range or keywords
    print("\n--- FETCHING NOVOON IDS BY SKU RANGE ---")
    query_ids = """
    SELECT CODID, DESCRICAO, COD_INTERNO 
    FROM dbo.MATERIAIS WITH (NOLOCK) 
    WHERE COD_INTERNO IN ('5000','5001','5002','5003','5004','5005','5006','5007','5008','5009','5010','5011','5012','5013','5014','5015','5016','5017','5018','5019')
    OR (DESCRICAO LIKE '%Novoon%' OR DESCRICAO LIKE '%NOVOON%')
    """
    cursor.execute(query_ids)
    mat_rows = cursor.fetchall()
    id_map = {row[0]: {"DESCRICAO": row[1], "SKU": row[2], "ERP_COST": 0.0, "QTY": 0.0} for row in mat_rows}
    all_ids = list(id_map.keys())
    print(f"Found {len(all_ids)} products.")

    # 2. Fetch Costs
    if all_ids:
        ids_str = ",".join(map(str, all_ids))
        print("\n--- FETCHING COSTS ---")
        cursor.execute(f"SELECT MATERIAL_ID, MAX(VLR_CUSTO) FROM dbo.ESTOQUE_MATERIAIS WITH (NOLOCK) WHERE MATERIAL_ID IN ({ids_str}) GROUP BY MATERIAL_ID")
        for row in cursor.fetchall():
            if row[0] in id_map:
                id_map[row[0]]["ERP_COST"] = float(row[1] or 0)

    # 3. Fetch Jan 2026 Sales
    if all_ids:
        print("\n--- FETCHING JAN 2026 SALES ---")
        query_sales = f"""
        SELECT i.CODID, SUM(i.QUANT)
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        WHERE p.DATA >= '20260101' AND p.DATA <= '20260131'
        AND i.CODID IN ({ids_str})
        AND ISNULL(p.POSICAO, '') NOT LIKE '%CANCEL%'
        GROUP BY i.CODID
        """
        cursor.execute(query_sales)
        for row in cursor.fetchall():
            if row[0] in id_map:
                id_map[row[0]]["QTY"] = float(row[1] or 0)

    # 4. Display Results
    results = []
    total_cmv = 0
    for mid, data in id_map.items():
        qty = data["QTY"]
        cost = data["ERP_COST"]
        cmv = qty * cost
        total_cmv += cmv
        results.append({
            "ID": mid,
            "SKU": data["SKU"],
            "NAME": data["DESCRICAO"],
            "ERP_COST": cost,
            "JAN_QTY": qty,
            "JAN_CMV": cmv
        })
    
    df = pd.DataFrame(results)
    print(df.to_string(index=False))
    print(f"\nGRAND TOTAL ERP CMV (JAN 2026): R$ {total_cmv:,.2f}")

except Exception as e:
    print(f"Fatal audit error: {e}")
finally:
    if conn:
        conn.close()
