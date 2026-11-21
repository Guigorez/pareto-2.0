"""
Guilhermina API Router
======================
Exposes endpoints for Guilhermina Megatron and her specialist agents.
"""

from datetime import date
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db
from app.modules.guilhermina.service import GuilherminaService

router = APIRouter(prefix="/guilhermina", tags=["Guilhermina Megatron AI"])


@router.get("/status")
def get_guilhermina_status(request: Request):
    """
    Returns the operational status of Guilhermina and registered specialist agents.
    """
    from app.core.config import settings
    has_gemini = bool(settings.GEMINI_API_KEY)
    has_openrouter = bool(settings.OPENROUTER_API_KEY)

    return {
        "status": "operational",
        "orchestrator": "Guilhermina Megatron",
        "ai_engine": "Gemini 3.8 Flash",
        "providers_configured": {
            "gemini_direct": has_gemini,
            "openrouter": has_openrouter,
        },
        "registered_specialists": [
            {"name": "Agente de Luneta", "domain": "Planejamento Comercial, Pricing & Pacing", "status": "active"},
            {"name": "Agente de Ads", "domain": "Tráfego, ACOS/TACOS & Marketing", "status": "active"},
        ],
        "caching_strategy": "Daily 8 AM Auto-Generation + On-Demand Manual Generation",
    }


@router.get("/luneta/insights")
async def get_luneta_insights(
    request: Request,
    period: Optional[str] = Query(None, description="Formato YYYY-MM, ex: 2026-08"),
    force_refresh: bool = Query(False, description="Força reanálise com Gemini 3.8 Flash"),
    target_date: Optional[str] = Query(None, description="Formato YYYY-MM-DD"),
    session: AsyncSession = Depends(get_tenant_db),
) -> Dict[str, Any]:
    """
    Retorna o diagnóstico da Luneta.
    Por padrão busca o relatório salvo no banco (8h da manhã).
    Se force_refresh=True, gera um novo diagnóstico na hora com Gemini 3.8 Flash.
    """
    company_id = request.state.company["id"]
    
    if period:
        try:
            parts = period.split("-")
            year, month = int(parts[0]), int(parts[1])
        except Exception:
            raise HTTPException(status_code=400, detail="Período inválido. Use o formato YYYY-MM (ex: 2026-08)")
    else:
        today = date.today()
        year, month = today.year, today.month

    ref_date = date.fromisoformat(target_date) if target_date else None

    return await GuilherminaService.get_or_generate_luneta_report(
        session=session,
        company_id=company_id,
        year=year,
        month=month,
        force_refresh=force_refresh,
        generated_by="manual_user" if force_refresh else "cache",
        target_date=ref_date,
    )


@router.post("/cron/daily-8am")
async def trigger_daily_8am_report(
    request: Request,
):
    """
    Gera o relatório diário das 8h da manhã para todas as empresas ativas.
    """
    import hmac
    import os

    cron_secret = os.getenv("CRON_SECRET", "")
    x_cron_secret = request.headers.get("x-cron-secret")
    user = getattr(request.state, "user", None) or {}
    has_valid_cron = bool(cron_secret and x_cron_secret and hmac.compare_digest(x_cron_secret, cron_secret))
    if not user.get("is_superuser") and not has_valid_cron:
        raise HTTPException(status_code=403, detail="Acesso restrito a administradores ou cron autorizado.")
    return await GuilherminaService.run_daily_8am_cron_all_companies()
