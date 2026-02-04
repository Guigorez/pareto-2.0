from sqlalchemy import text
from sqlmodel import Session
from app.core.database import erp_engine

def check_erp_oldest_safe():
    try:
        query = text("""
            SELECT TOP 1 PEDIDO, DATA, STATUS
            FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)
            ORDER BY DATA ASC
        """)
        
        with Session(erp_engine) as session:
            result = session.execute(query).mappings().first()
            if result:
                print(f"Oldest ERP Order Found:")
                print(f"  ID: {result['PEDIDO']}")
                print(f"  Data: {result['DATA']}")
                print(f"  Status: {result['STATUS']}")
            else:
                print("No ERP records found.")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    check_erp_oldest_safe()
