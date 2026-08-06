"""
Serviço que formata o relatório JSON da Guilhermina e despacha via WhatsApp.
Pode ser chamado manualmente ou pelo cron diário.
"""
import json
import re
from datetime import date
from sqlalchemy.orm import Session

from app.modules.sales.ads_agent.agent_service import run_daily_analysis
from app.modules.ai_agent.whatsapp_service import WhatsAppService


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


def _format_whatsapp_message(report: dict, target_date: date) -> str:
    """
    Converte o JSON da Guilhermina em uma mensagem rica e formatada para o WhatsApp.
    Usa negrito (*), itálico (_) e emojis para ótima escaneabilidade no celular/desktop.
    """
    produtos = report.get("analise_individual") or report.get("analiseindividual") or []
    status_conta = report.get("status_conta") or report.get("statusconta") or "Neutro"
    analise_global = report.get("analise_global") or report.get("analiseglobal") or ""
    
    status_emoji = {
        "Critico": "🚨",
        "Atencao": "⚠️",
        "Positivo": "✅",
        "Neutro": "📊"
    }.get(status_conta, "📊")

    lines = []
    lines.append(f"🤖 *GUILHERMINA MEGATRON* — Análise de Ads")
    lines.append(f"📅 *Data Ref:* {target_date.strftime('%d/%m/%Y')}")
    lines.append("")
    lines.append(f"{status_emoji} *STATUS GLOBAL DA CONTA:* {status_conta.upper()}")
    if analise_global:
        lines.append(f"_{analise_global}_")
    lines.append("")
    lines.append("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    lines.append("")

    for i, p in enumerate(produtos):
        produto = p.get("produto", "Produto")
        status_prod = p.get("status", "Neutro")
        leitura = p.get("leitura", "")
        comp = p.get("comparacao_dia_anterior", "")
        acao = p.get("acao_sugerida") or p.get("acaosugerida") or ""
        acao_mkt = p.get("acao_marketing", "")
        
        prod_emoji = {
            "Critico": "🚨",
            "Atencao": "⚠️",
            "Positivo": "✅",
            "Neutro": "🔸"
        }.get(status_prod, "🔸")
        
        lines.append(f"{prod_emoji} *{produto}*")
        if leitura:
            lines.append(f"🔍 *Diagnóstico:* {leitura}")
        if comp:
            lines.append(f"📈 *vs. Ontem:* {comp}")
        if acao:
            lines.append(f"🎯 *Ação Ads:* {acao}")
        if acao_mkt and str(acao_mkt).strip() and str(acao_mkt).lower() not in ["nenhuma", "não aplicável", "nao aplicavel", "-", ""]:
            lines.append(f"🛒 *Ação Promo (Carrinho):* {acao_mkt}")
            
        if i < len(produtos) - 1:
            lines.append("")
            lines.append("─────────────────────────────────")
            lines.append("")

    return "\n".join(lines).strip()


async def dispatch_guilhermina_report(db: Session, target_date: date, company_id: int, to_number: str = None, pre_generated_report: dict = None, excel_b64: str = None) -> tuple[bool, str]:
    """
    Executa a análise da Guilhermina e envia o resultado via WhatsApp.
    Retorna tuple(bool, str) com status e mensagem/motivo do erro.
    """
    svc = WhatsAppService(to_number=to_number)
    # Fail fast if destination number/group is not configured to avoid waiting 45s for LLM analysis
    if not svc.to_number:
        msg = "WHATSAPP_TO não configurado no arquivo .env."
        print(f"[WhatsApp Dispatch] {msg}")
        return False, msg

    if pre_generated_report:
        report = pre_generated_report
        raw = "Relatório fornecido pelo painel interativo."
    else:
        raw = await run_daily_analysis(db, target_date, company_id)
        report = _parse_report(raw)

    if not report:
        message = f"🤖 *Guilhermina Megatron* — {target_date.strftime('%d/%m/%Y')}\n\n{raw}"
    else:
        message = _format_whatsapp_message(report, target_date)

    svc = WhatsAppService(to_number=to_number)

    # 1. Tenta gerar e enviar o print visual do dashboard (Diário: apenas a data alvo)
    try:
        from app.modules.sales.ads_agent.dashboard_img_generator import generate_dashboard_print
        from app.core.company import Company
        comp = db.get(Company, company_id)
        comp_name = comp.name if comp else f"Empresa #{company_id}"

        start_date = target_date
        print(f"[WhatsApp Dispatch] Gerando print DIÁRIO da tela de vendas ({start_date.strftime('%d/%m/%Y')} - {comp_name})...")
        img_bytes = generate_dashboard_print(db, company_id, start_date, target_date)
        if img_bytes:
            caption = f"📊 *Dashboard de Vendas — {comp_name}*\n📅 Período Diário: {start_date.strftime('%d/%m/%Y')}\n\n🤖 *Central do Zap — Guilhermina Megatron*"
            await svc.send_image(img_bytes, caption=caption, filename=f"dashboard_{target_date.strftime('%Y%m%d')}.png")
            print("[WhatsApp Dispatch] Print do dashboard enviado com sucesso!")
        else:
            print("[WhatsApp Dispatch] Falha ou retorno vazio ao gerar print do dashboard.")
    except Exception as e:
        print(f"[WhatsApp Dispatch] Erro ao enviar print do dashboard: {e}")

    # 4. Envia o texto da mensagem
    success, svc_msg = await svc.send_message_detailed(message)
    
    # 5. Se o frontend forneceu o Excel (.xlsx) silencioso, envia como documento
    if excel_b64:
        doc_filename = f"Ads {target_date.strftime('%d-%m-%Y')} Geral.xlsx"
        doc_success, doc_msg = await svc.send_document(
            base64_data=excel_b64,
            caption="Planilha de Análise Ads",
            filename=doc_filename
        )
        if not doc_success:
            print(f"[WhatsApp] Falha ao anexar planilha: {doc_msg}")

    return success, svc_msg
