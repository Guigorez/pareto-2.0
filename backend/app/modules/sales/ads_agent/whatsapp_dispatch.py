"""
Serviço que formata o relatório JSON da Guilhermina e despacha via WhatsApp.
Pode ser chamado manualmente ou pelo cron diário.
"""
import json
from datetime import date
import structlog
from sqlalchemy.orm import Session

from app.modules.sales.ads_agent.agent_service import run_daily_analysis
from app.modules.ai_agent.whatsapp_service import WhatsAppService

log = structlog.get_logger("whatsapp_dispatch")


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
                log.warning("whatsapp.report_json_parse_error", error=str(e), preview=json_str[:100])
        return None
    except Exception as e:
        log.warning("whatsapp.report_parse_unexpected_error", error=str(e))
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
        log.warning("whatsapp.missing_destination", message=msg)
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

    try:
        from app.modules.sales.ads_agent.dashboard_img_generator import generate_dashboard_print
        from app.core.company import Company
        from app.core.database import run_sync_sqlmodel
        from sqlalchemy.ext.asyncio import AsyncSession

        if isinstance(db, AsyncSession):
            comp = await db.get(Company, company_id)
        else:
            comp = db.get(Company, company_id)
        comp_name = comp.name if comp else f"Empresa #{company_id}"

        start_date = target_date
        log.info(
            "whatsapp.generating_dashboard_print",
            target_date=start_date.strftime("%d/%m/%Y"),
            company_name=comp_name,
        )
        import asyncio
        if isinstance(db, AsyncSession):
            img_bytes = await run_sync_sqlmodel(
                db, lambda sync_s: generate_dashboard_print(sync_s, company_id, start_date, target_date)
            )
        else:
            img_bytes = await asyncio.to_thread(generate_dashboard_print, db, company_id, start_date, target_date)
        if img_bytes:
            caption = f"📊 *Dashboard de Vendas — {comp_name}*\n📅 Período Diário: {start_date.strftime('%d/%m/%Y')}\n\n🤖 *Central do Zap — Guilhermina Megatron*"
            await svc.send_image(img_bytes, caption=caption, filename=f"dashboard_{target_date.strftime('%Y%m%d')}.png")
            log.info("whatsapp.dashboard_print_sent", company_id=company_id)
        else:
            log.warning("whatsapp.dashboard_print_empty", company_id=company_id)
    except Exception as e:
        log.warning("whatsapp.dashboard_print_error", company_id=company_id, error=str(e))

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
            log.warning("whatsapp.document_attach_failed", error=doc_msg)

    return success, svc_msg
