import sys
import os

# Adiciona o diretório atual ao path
sys.path.append(os.getcwd())

from sqlmodel import Session
from app.core.database import engine, get_erp_session
from app.modules.sales.sync_service import SyncService

def run():
    print("⏳ Iniciando Carga Histórica (Isso pode demorar uns 2 min)...")

    # Conexão com Banco Local (Escrita)
    with Session(engine) as local_session:
        # Years to sync
        years = [2025, 2024, 2023] 

        for year in years:
            print(f"\n📅 Sincronizando Ano {year}...")
            # Agora passamos as duas sessões explicitamente
            try:
                # O get_erp_session é um generator (yield), precisamos extrair a session dele
                erp_gen = get_erp_session()
                erp_session = next(erp_gen)
                
                SyncService.sync_historical_sales(local_session, year, erp_session)
                
                print(f"✅ Ano {year} Concluído!")
                
                erp_session.close() # Importante fechar para não dar leak
            except Exception as e:
                print(f"❌ Erro ao sincronizar ano {year}: {e}")

if __name__ == "__main__":
    run()
