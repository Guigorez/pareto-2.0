import asyncio
import logging
from datetime import datetime, timedelta
from app.db.database import SessionLocal
from app.modules.ai_agent.context_builder import AdsContextBuilder
from app.modules.ai_agent.openrouter_client import OpenRouterClient
from app.modules.ai_agent.whatsapp_service import WhatsAppService

logger = logging.getLogger(__name__)

async def run_daily_analysis():
    # Simulando a operação para a company_id = 1 (A empresa principal do Pareto)
    # Em um ambiente multi-tenant real, iteraríamos pelas empresas ativas.
    company_id = 1
    
    # Target date: "todo dia as 9h da manha, ele ira analisar o desempenho de ads do dia anterior"
    target_date = (datetime.now() - timedelta(days=1)).date()
    
    try:
        logger.info(f"[Guilhermina Megatron] Iniciando coleta de contexto para a data {target_date}...")
        
        with SessionLocal() as session:
            context_json = AdsContextBuilder.build_daily_context(session, company_id, target_date)
            
        logger.info("[Guilhermina Megatron] Contexto coletado. Acionando OpenRouter (Claude 3.5 Sonnet)...")
        llm_client = OpenRouterClient()
        analysis = await llm_client.generate_analysis(context_json)
        
        logger.info("[Guilhermina Megatron] Análise gerada. Enviando relatório via WhatsApp...")
        whatsapp_client = WhatsAppService()
        
        # Formatando a mensagem final
        final_message = f"🤖 *Guilhermina Megatron* - Relatório Executivo ADS\n📅 Referência: {target_date.strftime('%d/%m/%Y')}\n\n{analysis}"
        
        success = await whatsapp_client.send_message(final_message)
        if success:
            logger.info("[Guilhermina Megatron] Relatório entregue no WhatsApp com sucesso!")
        else:
            logger.error("[Guilhermina Megatron] Falha ao enviar o relatório para o WhatsApp.")
            
    except Exception as e:
        logger.error(f"[Guilhermina Megatron] Erro fatal durante a rotina de análise: {str(e)}")

async def scheduler_loop():
    """
    Loop assíncrono que verifica continuamente a hora do sistema.
    Quando for 09:00 AM, ele aciona a Guilhermina Megatron.
    """
    logger.info("[Guilhermina Megatron] Cron job de monitoramento iniciado. Aguardando 09:00 AM...")
    
    while True:
        now = datetime.now()
        
        if now.hour == 9 and now.minute == 0:
            logger.info("[Guilhermina Megatron] 09:00 AM alcançado. Iniciando rotina diária...")
            
            # Aciona a tarefa em background sem bloquear o loop
            asyncio.create_task(run_daily_analysis())
            
            # Dorme por 61 minutos para garantir que não será executado duas vezes no mesmo dia
            await asyncio.sleep(3660)
        else:
            # Verifica a cada minuto
            await asyncio.sleep(60)

def start_agent_scheduler():
    """
    Inicia o scheduler. Pode ser chamado no evento 'startup' do FastAPI.
    """
    loop = asyncio.get_event_loop()
    loop.create_task(scheduler_loop())
