"""
Serviço que formata o relatório JSON da Guilhermina e despacha via Telegram.
Pode ser chamado manualmente ou pelo cron diário.
"""
import json
import re
from datetime import date
from sqlalchemy.orm import Session

from app.modules.sales.ads_agent.agent_service import run_daily_analysis
from app.modules.ai_agent.telegram_service import TelegramService


def _parse_report(raw: str) -> dict | None:
    """Extrai o JSON do relatório da Guilhermina, ignorando preambulos ou tags <think>."""
    try:
        start = raw.find('{')
        end = raw.rfind('}')
        if start != -1 and end != -1:
            json_str = raw[start:end+1]
            try:
                return json.loads(json_str)
            except Exception as e:
                print(f"JSON Parse Error: {e}")
                print(f"JSON STR:\n{json_str[:100]}...\n...\n{json_str[-100:]}")
        return None
    except Exception as e:
        print(f"Unexpected error in _parse_report: {e}")
        return None


def _format_telegram_message(report: dict) -> str:
    """
    Converte o JSON da Guilhermina em uma mensagem texto simples para o Telegram.
    Formato super simples, conforme solicitado pelo usuario.
    """
    produtos = report.get("analise_individual") or report.get("analiseindividual") or []

    lines = []
    for i, p in enumerate(produtos):
        produto = p.get("produto", "Produto")
        leitura = p.get("leitura", "")
        acao = p.get("acao_sugerida") or p.get("acaosugerida") or ""
        
        lines.append(f"*{produto}*,")
        lines.append("")
        lines.append(f"*leitura*: \"{leitura}\",")
        lines.append(f"*acaosugerida*: \"{acao}\"")
        if i < len(produtos) - 1:
            lines.append("")

    return "\n".join(lines).strip()


async def dispatch_guilhermina_report(db: Session, target_date: date, company_id: int) -> bool:
    """
    Executa a análise da Guilhermina e envia o resultado via Telegram.
    Retorna True se enviou com sucesso, False caso contrário.
    """
    svc = TelegramService()
    # Fail fast if tokens are not configured to avoid waiting 45s for LLM analysis
    if not svc.bot_token or not svc.chat_id:
        return False

    raw = await run_daily_analysis(db, target_date, company_id)
    report = _parse_report(raw)

    if not report:
        message = f"*Guilhermina Megatron — {target_date.strftime('%d/%m/%Y')}*\n\n{raw}"
    else:
        message = _format_telegram_message(report)

    svc = TelegramService()
    # Enviamos com parse_mode=None para evitar qualquer erro de Markdown (400 Bad Request)
    # e renderizar os asteriscos do jeito que o usuário pediu.
    return await svc.send_message(message, parse_mode=None)
