import io
import os
import pymssql
import pandas as pd
from dotenv import load_dotenv

# Try to mock the FastAPI endpoint logic to see if it executes correctly
def test_export():
    load_dotenv('backend/.env')
    
    # Let's read the real mercado libre excel that was provided in the query
    file_path = 'etiqueta/20260715_Vendas_BR_Mercado_Libre_y_Mercado_Shops_2026-07-15_08-26hs_1993765251.xlsx'
    if not os.path.exists(file_path):
        print(f"File not found: {file_path}")
        return
        
    with open(file_path, 'rb') as f:
        file_bytes = f.read()

    # Import ML processor
    import sys
    sys.path.append(os.path.abspath('backend'))
    from app.modules.finance.marketplace.services import MercadoLivreProcessor
    
    processor = MercadoLivreProcessor()
    df = processor.process_file(file_bytes, os.path.basename(file_path))
    
    print(f"Processor extracted {len(df)} rows.")
    
    order_ids = []
    for _, row in df.iterrows():
        oid = row.get("Id do Pedido Unificado") or row.get("order_id")
        if oid:
            oid = str(oid).strip().replace("LU-", "")
            order_ids.append(oid)
            
    print(f"Extracted {len(order_ids)} order_ids.")
    
    if not order_ids:
        print("No order ids found")
        return
        
    db_server = os.getenv("DB_SERVER")
    db_user = os.getenv("DB_USER")
    db_password = os.getenv("DB_PASSWORD")
    db_name = os.getenv("DB_NAME")
    
    try:
        conn = pymssql.connect(
            server=db_server,
            user=db_user,
            password=db_password,
            database=db_name
        )
        cursor = conn.cursor(as_dict=True)
        
        query = f"""
            SELECT PEDIDO as 'Número', ORIGEM as 'Origem', DATA as 'Data', COMPRADOR as 'Nome Cliente'
            FROM PEDIDO_MATERIAIS_CLIENTE
            WHERE SEUPEDIDO IN ({format_strings})
        """
        
        params = tuple(test_ids)
        cursor.execute(query, params)
        rows = cursor.fetchall()
        
        print(f"SQL query returned {len(rows)} rows.")
        if rows:
            print(rows[0])
        
        conn.close()
    except Exception as e:
        print(f"SQL Error: {e}")
        
if __name__ == "__main__":
    test_export()
