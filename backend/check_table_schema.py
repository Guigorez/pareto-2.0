from sqlmodel import Session, text
from app.core.database import engine
import sys

sys.stdout.reconfigure(encoding='utf-8')

def check_schema():
    print("--- CHECK SCHEMA ---")
    try:
        with Session(engine) as session:
            # Check ITENS Columns
            q = text("""
                SELECT COLUMN_NAME 
                FROM INFORMATION_SCHEMA.COLUMNS 
                WHERE TABLE_NAME = 'PEDIDO_MATERIAIS_ITENS_CLIENTE'
            """)
            res = [r[0].upper() for r in session.execute(q).fetchall()]
            required_itens = ['PEDIDO', 'MATERIAL', 'QUANT', 'VLR_UNIT', 'AUTOID']
            print("\nITENS Table Check:")
            for col in required_itens:
                print(f"  - {col}: {'FOUND' if col in res else 'MISSING'}")
            
            # Check MATERIAIS Columns
            q2 = text("""
                SELECT COLUMN_NAME 
                FROM INFORMATION_SCHEMA.COLUMNS 
                WHERE TABLE_NAME = 'MATERIAIS'
            """)
            res2 = [r[0].upper() for r in session.execute(q2).fetchall()]
            required_materials = ['CODID', 'DESCRICAO']
            print("\nMATERIAIS Table Check:")
            for col in required_materials:
                print(f"  - {col}: {'FOUND' if col in res2 else 'MISSING'}")

    except Exception as e:
        print(f"ERROR: {e}")

if __name__ == "__main__":
    check_schema()
