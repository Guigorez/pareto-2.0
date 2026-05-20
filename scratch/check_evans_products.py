import pymssql
import sqlite3
import os

server = 'erp.ambarxcall.com.br'
database = 'AmbarAnimoShop'
user = 'animoshop'
password = 'animo*shop1234'

evans_keywords = ["BP1ME025", "BP200W-A", "BP400W-A", "PE21N170RH", "PE21N170S", "EVANS"]

print("--- SEARCHING IN ERP SQL SERVER ---")
try:
    conn = pymssql.connect(
        server=server,
        user=user,
        password=password,
        database=database,
        login_timeout=15,
        timeout=60
    )
    cursor = conn.cursor(as_dict=True)
    
    # Let's search by keywords in COD_INTERNO, CODID, or DESCRICAO
    for kw in evans_keywords:
        print(f"\nSearching ERP for keyword: {kw}")
        query = f"SELECT CODID, COD_INTERNO, DESCRICAO, VLR_VENDA FROM dbo.MATERIAIS WHERE COD_INTERNO LIKE '%{kw}%' OR CODID LIKE '%{kw}%' OR DESCRICAO LIKE '%{kw}%'"
        cursor.execute(query)
        rows = cursor.fetchall()
        for r in rows:
            print(f"  CODID: {r['CODID']} | SKU (COD_INTERNO): {r['COD_INTERNO']} | DESCRICAO: {r['DESCRICAO']} | VLR_VENDA: {r['VLR_VENDA']}")
            
    conn.close()
except Exception as e:
    print(f"ERP Error: {e}")

print("\n--- SEARCHING IN LOCAL SQLite (pareto_app.db) ---")
try:
    db_paths = [
        "c:/Users/MatheusSampaio/Documents/Pareto 2.0/pareto_app.db",
        "c:/Users/MatheusSampaio/Documents/Pareto 2.0/backend/pareto_app.db"
    ]
    for db_path in db_paths:
        if os.path.exists(db_path):
            print(f"\nChecking: {db_path}")
            conn = sqlite3.connect(db_path)
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            # check companies
            cursor.execute("SELECT id, name, schema_name FROM companies")
            companies = cursor.fetchall()
            print("  Companies:")
            for c in companies:
                print(f"    ID: {c['id']} | Name: {c['name']} | Schema: {c['schema_name']}")
                
            for kw in evans_keywords:
                cursor.execute("SELECT * FROM inventory WHERE product_name LIKE ? OR sku LIKE ?", (f"%{kw}%", f"%{kw}%"))
                rows = cursor.fetchall()
                if rows:
                    print(f"  Found in inventory for '{kw}':")
                    for r in rows:
                        print(f"    ID: {r['id']} | Company: {r['company_id']} | SKU: {r['sku']} | Name: {r['product_name']} | Cost: {r['cost_price']}")
            conn.close()
except Exception as e:
    print(f"SQLite Error: {e}")
