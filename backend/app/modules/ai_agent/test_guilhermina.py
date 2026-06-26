import asyncio
import os
import sys
from datetime import datetime, timedelta

# Adiciona a raiz do backend ao PYTHONPATH para permitir imports do 'app'
sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))

from sqlmodel import Session
from app.core.database import _sync_engine
from app.modules.ai_agent.context_builder import AdsContextBuilder
from app.modules.ai_agent.openrouter_client import OpenRouterClient

async def test_agent():
    print("🤖 Iniciando teste da Guilhermina Megatron (Local, sem Telegram)...\n")
    
    company_id = 1
    # Usando o dia de ontem como alvo
    target_date = (datetime.now() - timedelta(days=1)).date()
    
    print(f"📊 Coletando contexto de ADS para o dia {target_date}...")
    try:
        with Session(_sync_engine) as session:
            context_json = AdsContextBuilder.build_daily_context(session, company_id, target_date)
            
        print("✅ Contexto coletado com sucesso. Amostra do contexto:")
        print(f"{context_json[:300]}...\n")
        
        print("🧠 Invocando DeepSeek via OpenRouter...")
        llm_client = OpenRouterClient()
        analysis = await llm_client.generate_analysis(context_json)
        
        print("\n================ RELATÓRIO DA GUILHERMINA =================\n")
        print(analysis)
        print("\n===========================================================\n")
        
    except Exception as e:
        print(f"❌ Ocorreu um erro durante o teste: {e}")

if __name__ == "__main__":
    from dotenv import load_dotenv
    # Carrega o .env antes de rodar
    dotenv_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))), ".env")
    load_dotenv(dotenv_path)
    
    asyncio.run(test_agent())
