import os
import sys
import pandas as pd
from sqlalchemy import create_engine
from sqlmodel import Session, select
from dotenv import load_dotenv
import pymssql

# Add the backend path to sys.path so we can import app modules
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.core.company import Company

def run():
    load_dotenv()
    DB_PATH = os.environ.get('DATABASE_URL').replace('postgresql://', 'postgresql+psycopg2://')
    engine = create_engine(DB_PATH)

    with Session(engine) as s:
        company = s.exec(select(Company).where(Company.id == 2)).first()
        if not company:
            print("Company Novoon not found.")
            return
            
        print(f"Connecting to {company.name} ERP...")
        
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
    
    query = """
    SELECT
        YEAR(CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE)) as Ano,
        MONTH(CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE)) as Mes,
        SUM(ISNULL(nf.NF_VLR_VICMSUFDEST, 0) + ISNULL(nf.NF_VLR_VFCPUFDEST, 0)) as Total_DIFAL,
        COUNT(DISTINCT p.PEDIDO) as Qtd_Pedidos
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    JOIN dbo.NOTA_FISCAL nf WITH (NOLOCK) ON p.NF_ID = nf.NF_ID
    WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) >= '2026-01-01'
      AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
    GROUP BY
        YEAR(CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE)),
        MONTH(CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE))
    ORDER BY Ano, Mes
    """
    
    print("Running query...")
    df = pd.read_sql(query, conn)
    
    # Calculate a nice formatted month string
    month_names = {
        1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril", 
        5: "Maio", 6: "Junho", 7: "Julho", 8: "Agosto", 
        9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro"
    }
    df['Mes_Nome'] = df['Mes'].map(month_names)
    df['Periodo'] = df['Mes_Nome'] + " / " + df['Ano'].astype(str)
    
    # Reorder columns
    df = df[['Periodo', 'Ano', 'Mes', 'Total_DIFAL', 'Qtd_Pedidos']]
    
    output_path = os.path.abspath("../Relatorio_DIFAL_Novoon_2026.xlsx")
    df.to_excel(output_path, index=False)
    print(f"Report generated at: {output_path}")

if __name__ == "__main__":
    run()
