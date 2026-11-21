"""
Cron Router - Secure Sync Trigger Endpoints
=============================================

These endpoints are called exclusively by Render Cron Jobs.
They are protected by a secret API key to prevent unauthorized triggering.

Authentication: Header `X-Cron-Secret: <CRON_SECRET env var>`
"""

import hmac
import os
from fastapi import APIRouter, Header, HTTPException, BackgroundTasks, Query
from typing import Optional
import structlog

router = APIRouter()
log = structlog.get_logger("cron")

CRON_SECRET = os.getenv("CRON_SECRET", "")


def _require_cron_secret(x_cron_secret: Optional[str]):
    """Validate the cron secret header using constant-time comparison."""
    cron_secret = os.getenv("CRON_SECRET") or CRON_SECRET
    if not cron_secret:
        raise HTTPException(
            status_code=500,
            detail="CRON_SECRET not configured on this server."
        )
    if not x_cron_secret:
        raise HTTPException(
            status_code=403,
            detail="Forbidden. X-Cron-Secret header is missing."
        )
    if not hmac.compare_digest(x_cron_secret, cron_secret):
        log.warning("cron.invalid_secret")
        raise HTTPException(
            status_code=403,
            detail="Forbidden. Invalid X-Cron-Secret header value."
        )


@router.post("/sync/sales")
async def trigger_sales_sync(
    background_tasks: BackgroundTasks,
    sync_type: str = "delta",
    x_cron_secret: Optional[str] = Header(None)
):
    """
    Triggered by Render Cron Job to sync sales from ERP.
    Protected by X-Cron-Secret header.
    Accepts sync_type: 'delta' (default) or 'full'.
    """
    _require_cron_secret(x_cron_secret)

    if sync_type not in ("delta", "full"):
        raise HTTPException(status_code=400, detail="sync_type must be 'delta' or 'full'")

    from app.core.scheduler import sync_sales_all_companies
    background_tasks.add_task(sync_sales_all_companies, sync_type=sync_type)

    return {
        "status": "accepted",
        "message": f"Sales sync ({sync_type}) started in background.",
        "sync_type": sync_type,
    }


@router.post("/sync/inventory")
async def trigger_inventory_sync(
    background_tasks: BackgroundTasks,
    x_cron_secret: Optional[str] = Header(None)
):
    """
    Triggered by Render Cron Job to sync inventory from ERP.
    Protected by X-Cron-Secret header.
    """
    _require_cron_secret(x_cron_secret)

    from app.core.scheduler import sync_inventory_all_companies
    background_tasks.add_task(sync_inventory_all_companies)

    return {
        "status": "accepted",
        "message": "Inventory sync started in background.",
    }


@router.post("/sync/all")
async def trigger_full_sync(
    background_tasks: BackgroundTasks,
    sync_type: str = "delta",
    x_cron_secret: Optional[str] = Header(None)
):
    """
    Triggered by Render Cron Job to sync BOTH sales AND inventory from ERP
    in a single call. This is the recommended endpoint for scheduled syncs.
    Protected by X-Cron-Secret header.
    Accepts sync_type: 'delta' (default) or 'full' (for sales portion).
    """
    _require_cron_secret(x_cron_secret)

    if sync_type not in ("delta", "full"):
        raise HTTPException(status_code=400, detail="sync_type must be 'delta' or 'full'")

    from app.core.scheduler import sync_sales_all_companies, sync_inventory_all_companies

    async def run_all():
        await sync_sales_all_companies(sync_type=sync_type)
        await sync_inventory_all_companies()

    background_tasks.add_task(run_all)

    return {
        "status": "accepted",
        "message": f"Full sync (sales {sync_type} + inventory) started in background.",
        "sync_type": sync_type,
    }


@router.post("/sync/resync")
async def trigger_resync(
    background_tasks: BackgroundTasks,
    months: int = Query(2, ge=1, le=12),
    x_cron_secret: Optional[str] = Header(None)
):
    """
    Triggered by the daily reconciliation schedule for ghost-sale detection.
    Re-syncs recent months including cancelled and refunded orders.
    Protected by X-Cron-Secret header.
    """
    _require_cron_secret(x_cron_secret)

    from app.core.scheduler import resync_recent_all_companies
    background_tasks.add_task(resync_recent_all_companies, months)

    return {
        "status": "accepted",
        "message": "Ghost-sale re-sync started in background.",
        "months": months,
    }


@router.get("/sync/status")
async def sync_status(
    x_cron_secret: Optional[str] = Header(None)
):
    """
    Returns current sync status (last sync time, next scheduled run).
    Protected by X-Cron-Secret header.
    """
    _require_cron_secret(x_cron_secret)

    from app.core.sync_engine import get_sync_status
    return await get_sync_status()


@router.get("/sync/runs")
async def list_sync_runs(
    limit: int = Query(20, ge=1, le=100),
    x_cron_secret: Optional[str] = Header(None),
):
    """
    Returns recent sync run logs from sync_runs table.
    Protected by X-Cron-Secret header.
    """
    _require_cron_secret(x_cron_secret)
    from sqlalchemy import desc, select
    from app.core.database import async_session_factory
    from app.modules.sales.models import SyncRun

    async with async_session_factory() as session:
        stmt = select(SyncRun).order_by(desc(SyncRun.started_at)).limit(limit)
        result = await session.execute(stmt)
        runs = result.scalars().all()
        return [run.model_dump() for run in runs]



@router.post("/ads/safety-profile/rebuild")
async def trigger_ads_safety_rebuild(
    background_tasks: BackgroundTasks,
    window_days: int = 90,
    x_cron_secret: Optional[str] = Header(None)
):
    """
    Triggered by Render Cron Job to rebuild ADS safety profiles.
    Protected by X-Cron-Secret header.
    """
    _require_cron_secret(x_cron_secret)

    if window_days < 7 or window_days > 365:
        raise HTTPException(status_code=400, detail="window_days must be between 7 and 365")

    from app.core.scheduler import rebuild_ads_safety_profiles_all_companies
    background_tasks.add_task(rebuild_ads_safety_profiles_all_companies, None, window_days)

    return {
        "status": "accepted",
        "message": "ADS safety profile rebuild started in background.",
        "window_days": window_days,
    }


@router.post("/guilhermina/daily-report")
async def trigger_guilhermina_daily_report(
    background_tasks: BackgroundTasks,
    company_id: int = 1,
    x_cron_secret: Optional[str] = Header(None),
):
    """
    Executa a análise diária da Guilhermina e envia via WhatsApp.
    Disparado pelo Render Cron Job às 09:00 AM (BRT).
    Protegido por X-Cron-Secret header.
    """
    _require_cron_secret(x_cron_secret)

    from datetime import date
    from app.core.database import async_session_factory
    from app.modules.sales.ads_agent.whatsapp_dispatch import dispatch_guilhermina_report

    async def run():
        today = date.today()
        async with async_session_factory() as db:
            ok, msg = await dispatch_guilhermina_report(db, today, company_id)
            log.info(
                "cron.guilhermina_whatsapp_dispatch",
                ok=ok,
                detail=msg,
                date=str(today),
                company_id=company_id,
            )

    background_tasks.add_task(run)

    return {
        "status": "accepted",
        "message": "Guilhermina daily report started in background.",
        "company_id": company_id,
    }


@router.post("/guilhermina/daily-8am")
async def trigger_guilhermina_daily_8am(
    background_tasks: BackgroundTasks,
    x_cron_secret: Optional[str] = Header(None),
):
    """
    Executa a análise diária das 08:00 AM da Guilhermina (Luneta & Comercial)
    para todas as empresas e salva no banco de dados para acesso instantâneo com custo zero.
    """
    _require_cron_secret(x_cron_secret)
    from app.modules.guilhermina.service import GuilherminaService

    async def run():
        await GuilherminaService.run_daily_8am_cron_all_companies()

    background_tasks.add_task(run)
    return {
        "status": "accepted",
        "message": "Guilhermina 8 AM daily analysis started across all companies."
    }


@router.post("/forecast/inventory-health-audit")
async def trigger_inventory_health_audit_cron(
    background_tasks: BackgroundTasks,
    x_cron_secret: Optional[str] = Header(None),
):
    """
    Executa a auditoria proativa de saúde de estoque (riscos de ruptura e excesso)
    para todas as empresas e atualiza a tabela forecast_alerts.
    """
    _require_cron_secret(x_cron_secret)
    from app.core.scheduler import audit_inventory_health_all_companies

    background_tasks.add_task(audit_inventory_health_all_companies)
    return {
        "status": "accepted",
        "message": "Auditoria proativa de saude de estoque iniciada em background para todas as empresas.",
    }


@router.post("/forecast/shadow-accuracy-audit")
async def trigger_shadow_accuracy_audit_cron(
    background_tasks: BackgroundTasks,
    lookback_days: int = Query(default=90, ge=7, le=365),
    x_cron_secret: Optional[str] = Header(None),
):
    """
    Executa a auditoria de acurácia realizada (shadow mode) e detecção de drift
    para todas as empresas, atualizando actual_value e gerando alertas de drift.
    """
    _require_cron_secret(x_cron_secret)
    from app.core.scheduler import audit_shadow_forecast_all_companies

    background_tasks.add_task(audit_shadow_forecast_all_companies, lookback_days)
    return {
        "status": "accepted",
        "message": "Auditoria de acuracia e drift de forecasting iniciada em background para todas as empresas.",
    }




