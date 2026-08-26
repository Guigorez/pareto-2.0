"""
Cron Router - Secure Sync Trigger Endpoints
=============================================

These endpoints are called exclusively by Render Cron Jobs.
They are protected by a secret API key to prevent unauthorized triggering.

Authentication: Header `X-Cron-Secret: <CRON_SECRET env var>`
"""

import os
from fastapi import APIRouter, Header, HTTPException, BackgroundTasks
from typing import Optional, List, Dict, Any
from app.core.database import read_erp_polars, get_async_session
from sqlalchemy import text
from app.core.context import company_context

router = APIRouter()

CRON_SECRET = os.getenv("CRON_SECRET", "")


def _require_cron_secret(x_cron_secret: Optional[str]):
    """Validate the cron secret header."""
    if not CRON_SECRET:
        raise HTTPException(
            status_code=500,
            detail="CRON_SECRET not configured on this server."
        )
    if not x_cron_secret:
        raise HTTPException(
            status_code=403,
            detail="Forbidden. X-Cron-Secret header is missing."
        )
    if x_cron_secret != CRON_SECRET:
        # For security, we don't show the expected secret, but we show the lengths in internal logs
        print(f"[Cron] Secret mismatch. Header length: {len(x_cron_secret)}, Expected length: {len(CRON_SECRET)}")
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
    x_cron_secret: Optional[str] = Header(None)
):
    """
    Triggered by Render Cron Job (bi-weekly) for ghost-sale detection.
    Re-syncs last 2 months including cancelled orders.
    Protected by X-Cron-Secret header.
    """
    _require_cron_secret(x_cron_secret)

    from app.core.scheduler import resync_recent_all_companies
    background_tasks.add_task(resync_recent_all_companies)

    return {
        "status": "accepted",
        "message": "Ghost-sale re-sync started in background.",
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


@router.get("/diag/erp-query")
async def diag_erp_query(
    query: str,
    company_id: int = 2
):
    # TEMPORARY DIAGNOSTIC
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = :cid"), {"cid": company_id})
        row = res.fetchone()
        if row:
            company = dict(row._mapping)
        break
    
    token = company_context.set(company)
    try:
        df = read_erp_polars(query)
        return df.to_dicts()
    finally:
        company_context.reset(token)


@router.get("/diag/erp-header")
async def diag_erp_header(
    pedido_id: int,
    company_id: int = 2
):
    # TEMPORARY DIAGNOSTIC
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = :cid"), {"cid": company_id})
        row = res.fetchone()
        if row:
            company = dict(row._mapping)
        break
    
    token = company_context.set(company)
    try:
        query = f"SELECT * FROM dbo.PEDIDO_MATERIAIS_CLIENTE WHERE PEDIDO = {pedido_id}"
        df = read_erp_polars(query)
        return df.to_dicts()
    finally:
        company_context.reset(token)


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
    from sqlmodel import Session
    from app.core.database import engine
    from app.modules.sales.ads_agent.whatsapp_dispatch import dispatch_guilhermina_report

    async def run():
        today = date.today()
        with Session(engine) as db:
            ok, msg = await dispatch_guilhermina_report(db, today, company_id)
            status = "sent" if ok else f"failed ({msg})"
            print(f"[Guilhermina] WhatsApp dispatch {status} for {today} (company {company_id})")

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



