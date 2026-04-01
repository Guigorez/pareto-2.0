"""
Sync Router - Manual Sync and Status Endpoints
===============================================

Provides API endpoints for:
- Manual sync trigger (requires admin auth)
- Sync status monitoring
"""

import time
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request
from app.core.context import company_context

from pydantic import BaseModel

router = APIRouter()


class SyncTriggerRequest(BaseModel):
    """Request body for manual sync trigger."""
    sync_type: Literal["delta", "full"] = "delta"


class SyncStatusResponse(BaseModel):
    """Response for sync status endpoint."""
    last_sync: Optional[str]
    next_sync: Optional[str]
    total_cached_sales: int
    status: str


@router.post("/trigger")
async def trigger_sync(
    req: SyncTriggerRequest,
    request: Request,
    background_tasks: BackgroundTasks
):
    """
    Manually trigger a sync job (requires superuser).
    Runs in background to not block the response.
    """
    from app.core.sync_engine import sync_sales_from_erp
    
    company = request.state.company
    company_id = company["id"]
    
    async def sync_wrapper():
        token = company_context.set(company)
        try:
            await sync_sales_from_erp(company_id, sync_type=req.sync_type)
        finally:
            company_context.reset(token)

    # Run sync in background
    background_tasks.add_task(sync_wrapper)


    
    return {
        "message": f"Sync job queued ({req.sync_type})",
        "status": "queued",
        "triggered_by": "dev_button"
    }


@router.post("/resync-range")
async def resync_range(
    request: Request,
    background_tasks: BackgroundTasks,
    start_date: date = Query(..., description="Data inicial (ex: 2024-01-01)"),
    end_date: date = Query(..., description="Data final (ex: 2025-12-31)"),
    include_cancellations: bool = Query(
        True,
        description="Inclui pedidos cancelados para atualizar status local",
    ),
):
    """
    Re-sync vendas de um intervalo de datas usando o sync engine novo.
    Por padrão inclui pedidos cancelados para atualizar status local.
    """
    from app.core.sync_engine import sync_sales_range

    if start_date > end_date:
        raise HTTPException(status_code=400, detail="start_date deve ser anterior ou igual a end_date")

    max_days = 365 * 3
    if (end_date - start_date).days > max_days:
        raise HTTPException(status_code=400, detail=f"Intervalo máximo permitido: {max_days} dias")

    company = request.state.company
    company_id = company["id"]

    async def sync_wrapper():
        token = company_context.set(company)
        try:
            await sync_sales_range(
                company_id,
                start_date,
                end_date,
                include_cancellations=include_cancellations,
            )
        finally:
            company_context.reset(token)

    background_tasks.add_task(sync_wrapper)

    return {
        "message": f"Re-sync em fila: {start_date} até {end_date}",
        "status": "queued",
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "include_cancellations": include_cancellations,
    }


@router.get("/status", response_model=SyncStatusResponse)
async def get_sync_status(request: Request):
    """
    Get current sync status including last sync time and cached records count.
    """
    from app.core.sync_engine import get_sync_status as _get_status
    company_id = request.state.company["id"]
    
    try:
        status = await _get_status(company_id)

        return SyncStatusResponse(**status)
    except Exception as e:
        return SyncStatusResponse(
            last_sync=None,
            next_sync=None,
            total_cached_sales=0,
            status=f"error: {str(e)}"
        )


@router.get("/next")
async def get_next_sync():
    """Get next scheduled sync time."""
    from app.core.scheduler import get_next_sync_time
    
    next_time = get_next_sync_time()
    
    if next_time:
        return {
            "next_sync": next_time.isoformat(),
            "in_minutes": max(0, int((next_time.timestamp() - time.time()) / 60))
        }
    
    return {"next_sync": None, "in_minutes": None}

