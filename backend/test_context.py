import sys
import os

# Adiciona a raiz do backend ao PYTHONPATH para resolver os imports locais
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from datetime import date, timedelta
from sqlmodel import create_engine, Session
from app.modules.ai_agent.context_builder import AdsContextBuilder

# Use local sqlite for testing
engine = create_engine("sqlite:///local_pareto.db")

def test_context_builder():
    try:
        with Session(engine) as session:
            target = date.today() - timedelta(days=1)
            print(f"Buscando contexto para {target}...")
            
            context_json = AdsContextBuilder.build_daily_context(session, 1, target)
            print("=== CONTEXTO GERADO COM SUCESSO ===")
            print(context_json[:500] + "\n... [TRUNCATED] ...\n")
            
    except Exception as e:
        print("ERRO FATAL:", e)
        raise

if __name__ == "__main__":
    test_context_builder()
