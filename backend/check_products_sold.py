from sqlmodel import Session, text
from app.core.database import engine
import sys

sys.stdout.reconfigure(encoding='utf-8')

def check_products():
    print("--- VERIFICANDO PRODUTOS VENDIDOS HOJE ---")
    with Session(engine) as session:
        # Check DB
        db = session.execute(text("SELECT DB_NAME()")).scalar()
        print(f"Banco: {db}")
        
        # Check Recent Products Sold
        q = text("""
            SELECT TOP 5 
                i.DESCRICAOPROD as produto,
                SUM(i.QUANT * i.VLR_UNIT) as total
            FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
            JOIN dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) ON i.PEDIDO = p.PEDIDO
            WHERE CAST(p.DATA as DATE) = '2026-02-03'
            GROUP BY i.DESCRICAOPROD
            ORDER BY total DESC
        """)
        print("\nTop 5 Produtos vendidos em 03/02/2026:")
        for row in session.execute(q).fetchall():
            print(f"  - {row[0]}: R$ {row[1]}")

if __name__ == "__main__":
    check_products()
