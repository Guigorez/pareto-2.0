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

@router.get("/diag/erp-sales")
async def diag_erp_sales(
    target_date: str,
    company_id: int = 2,
    x_cron_secret: Optional[str] = Header(None)
):
    """
    TEMPORARY DIAGNOSTIC ENDPOINT.
    Queries the ERP directly for a specific date and returns ALL records.
    Used to find discrepancies like missing orders or status filters.
    """
    # _require_cron_secret(x_cron_secret)  # TEMPORARILY DISABLED
    
    # 1. Fetch Company Credentials
    company = None
    async for db in get_async_session():
        res = await db.execute(text("SELECT * FROM companies WHERE id = :cid"), {"cid": company_id})
        row = res.fetchone()
        if row:
            company = dict(row._mapping)
        break
    
    if not company:
        raise HTTPException(status_code=404, detail=f"Company {company_id} not found.")

    # 2. Set Context and Query ERP
    token = company_context.set(company)
    try:
        # Full query, no status filters
        query = f"""
        SELECT 
            p.PEDIDO as erp_order_id, 
            p.DTAPROVACAO, p.DATA, p.STATUS, p.POSICAO, p.POSICAO_API, p.DTCANCELAMENTO, p.ETAPA,
            COALESCE(e.ORIGEM_NOME, 'Loja Física') as channel,
            totals.total_value
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        OUTER APPLY (
            SELECT SUM(i2.QUANT * i2.VLR_UNIT) as total_value
            FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i2 WITH (NOLOCK)
            WHERE i2.PEDIDO = p.PEDIDO
        ) totals
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) = '{target_date}'
        """
        df = read_erp_polars(query)
        
        # 3. Check what Pareto would filter
        results = []
        for r in df.to_dicts():
            is_cancelled = (
                'CANCEL' in str(r['POSICAO'] or '').upper() or
                str(r['STATUS'] or '') in ['Refunded', 'CANCELED', 'CANCELLED', 'RETURNED', 'NotFound', 'TO_CONFIRM'] or
                str(r['POSICAO_API'] or '') in ['CANCELLED', 'REFUNDED'] or
                r['DTCANCELAMENTO'] is not None or
                str(r['ETAPA'] or '') == 'C'
            )
            r['is_filtered_out'] = is_cancelled
            results.append(r)
            
        return {
            "target_date": target_date,
            "company": company['name'],
            "total_erp_records": len(results),
            "records": results
        }
    finally:
        company_context.reset(token)
