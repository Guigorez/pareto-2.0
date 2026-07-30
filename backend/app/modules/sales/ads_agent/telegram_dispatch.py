"""
Deprecated: Redireciona para o novo serviço de disparo via WhatsApp (whatsapp_dispatch).
Mantido por compatibilidade com scripts ou crons antigos.
"""
from app.modules.sales.ads_agent.whatsapp_dispatch import dispatch_guilhermina_report, _parse_report, _format_whatsapp_message
