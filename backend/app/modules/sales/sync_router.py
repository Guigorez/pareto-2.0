"""
Sync Router - Manual Sync and Status Endpoints
===============================================

Provides API endpoints for:
- Manual sync trigger (requires admin auth)
- Sync status monitoring
"""

import time
from typing import Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Request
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

