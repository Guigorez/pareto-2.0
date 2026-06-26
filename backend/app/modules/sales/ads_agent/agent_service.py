from datetime import date
from sqlalchemy.orm import Session
from .system_prompt import GUILHERMINA_SYSTEM_PROMPT
from .context_builder import build_daily_ads_context
from .llm_client import call_guilhermina_llm

async def run_daily_analysis(db: Session, target_date: date, company_id: int) -> str:
    """
    Executa a análise de Ads para um dia específico.
    """
    # 1. Constrói o contexto com base nos dados do banco
    context = build_daily_ads_context(db, target_date, company_id)
    
    # 2. Chama a LLM
    response = await call_guilhermina_llm(GUILHERMINA_SYSTEM_PROMPT, context)
    
    # 3. Retorna o texto gerado
    return response
