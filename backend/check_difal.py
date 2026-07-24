import os
import sys
from sqlalchemy import create_engine
from sqlmodel import Session, select
from dotenv import load_dotenv
import pymssql

# Add the backend path to sys.path so we can import app modules
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.core.company import Company

def get_columns():
    load_dotenv()
    DB_PATH = os.environ.get('DATABASE_URL').replace('postgresql://', 'postgresql+psycopg2://')
    engine = create_engine(DB_PATH)

    with Session(engine) as s:
        company = s.exec(select(Company).where(Company.is_active == True)).first()
        if not company:
            print("No active company found.")
            return
            
        print(f"Using company: {company.name}")
        
        server = company.erp_server
        database = company.erp_database
        user = company.erp_user
        password = company.erp_password

    conn = pymssql.connect(
        server=server,
        user=user,
        password=password,
        database=database
    )
    cursor = conn.cursor(as_dict=True)
    
    query = """
    SELECT COLUMN_NAME, DATA_TYPE
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_NAME = 'NOTA_FISCAL'
      AND COLUMN_NAME LIKE '%DIFAL%'
    """
    cursor.execute(query)
    rows = cursor.fetchall()
    
    print("Columns with DIFAL in NOTA_FISCAL:")
    for row in rows:
        print(f"- {row['COLUMN_NAME']} ({row['DATA_TYPE']})")
        
    print("\nAlso checking PEDIDO_MATERIAIS_CLIENTE for DIFAL just in case:")
    query_pedidos = """
    SELECT COLUMN_NAME, DATA_TYPE
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_NAME = 'PEDIDO_MATERIAIS_CLIENTE'
      AND COLUMN_NAME LIKE '%DIFAL%'
    """
    cursor.execute(query_pedidos)
    rows2 = cursor.fetchall()
    for row in rows2:
        print(f"- {row['COLUMN_NAME']} ({row['DATA_TYPE']})")

    # Let's also print all columns from NOTA_FISCAL in case it's named something else
    print("\nColumns in NOTA_FISCAL containing ICMS or VALOR or VLR:")
    query_all = """
    SELECT COLUMN_NAME, DATA_TYPE
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_NAME = 'NOTA_FISCAL'
      AND (COLUMN_NAME LIKE '%ICMS%' OR COLUMN_NAME LIKE '%VLR%' OR COLUMN_NAME LIKE '%VALOR%')
    """
    cursor.execute(query_all)
    rows4 = cursor.fetchall()
    for row in rows4:
        print(f"- {row['COLUMN_NAME']} ({row['DATA_TYPE']})")
        
    conn.close()

if __name__ == "__main__":
    get_columns()
