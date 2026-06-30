import sys
import asyncio
from datetime import date
sys.path.append('.')
from app.core.database import _sync_engine
from sqlalchemy.orm import Session
from app.modules.sales.ads_upload_service import AdsUploadService

dummy_csv = """#,Nome do Anúncio,Status,Tipos de Anúncios,ID do produto,Criativo,Tipo de correspondência,Orçamento,Período,Impressões,Cliques,CTR,Conversões,Itens Vendidos Diretos,Custo por Conversão,VGM direto,VGM,ROI direto,ROI,CPV direto,CPV,Despesas,Posição Média
2,"Air Fryer 4,5L Digital...",Em Andamento,Anúncio de Produto Automático,22598098387,-,-,Sem Limite,Sem limite de tempo,69.412,4.354,6,27%,275,275,"R$ 1,48","R$ 50.155,90","R$ 50.155,90",122.92,122.92,2,"11,26","21,55",2,4,4,66,"R$ 408,03",3
1,"Air Fryer 12L...",Em Andamento,Anúncio de Produto Automático,11111111111,-,-,Sem Limite,Sem limite de tempo,10.000,1.000,10,00%,100,100,"R$ 1,00","R$ 10.000,00","R$ 10.000,00",100.00,100.00,2,"11,26","21,55",2,4,4,66,"R$ 100,00",1
"""

class MockFile:
    async def read(self):
        with open("../Dados+Gerais+de+Anúncios+Shopee-25_06_2026-25_06_2026.csv", "rb") as f:
            return f.read()

def main():
    with Session(_sync_engine) as session:
        try:
            from app.modules.sales.models import AdSpend
            print("--- AdSpend ---")
            spends = session.query(AdSpend).filter(AdSpend.company_id == 2).all()
            for s in spends:
                print(f"SKU: {s.product_sku} Date: {s.spend_date} Spent: {s.spent} Budget: {s.budget}")
        except Exception as e:
            print("Error:", str(e))

if __name__ == "__main__":
    main()
