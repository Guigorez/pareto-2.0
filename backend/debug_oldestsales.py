from datetime import datetime
from sqlmodel import Session, select, func
from app.core.database import engine, erp_engine
from app.modules.sales.models import Sale
from sqlalchemy import text

def find_oldest_sales():
    print("=== Buscando a venda mais antiga ===")
    
    # 1. Local Database (SQLite)
    try:
        with Session(engine) as session:
            statement = select(Sale).order_by(Sale.issue_date.asc()).limit(1)
            oldest_local = session.exec(statement).first()
            
            if oldest_local:
                print(f"\n[Banco Local - pareto_app.db]")
                print(f"  ID Pedido: {oldest_local.erp_order_id}")
                print(f"  Data: {oldest_local.issue_date}")
                print(f"  Valor: R$ {oldest_local.total_value:.2f}")
                print(f"  Status: {oldest_local.status}")
            else:
                print(f"\n[Banco Local] Nenhuma venda encontrada.")
    except Exception as e:
        print(f"\n[Banco Local] Erro: {e}")

    # 2. ERP Database (SQL Server)
    try:
        query = text("""
            SELECT TOP 1
                PEDIDO as order_id,
                DATA as date,
                STATUS as status,
                VALOR_LIQUIDO as value
            FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)
            ORDER BY DATA ASC
        """)
        
        with Session(erp_engine) as session:
            result = session.execute(query).mappings().first()
            
            if result:
                print(f"\n[ERP Legacy - SQL Server]")
                print(f"  ID Pedido: {result['order_id']}")
                print(f"  Data: {result['date']}")
                print(f"  Valor: R$ {result['value']:.2f}")
                print(f"  Status: {result['status']}")
            else:
                print(f"\n[ERP] Nenhuma venda encontrada.")
    except Exception as e:
        print(f"\n[ERP] Erro: {e}")

if __name__ == "__main__":
    find_oldest_sales()
