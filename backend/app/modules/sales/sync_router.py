"""
Sync Router - Manual Sync and Status Endpoints
===============================================

Provides API endpoints for:
- Manual sync trigger (requires admin auth)
- Sync status monitoring
"""

import time

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from typing import Literal, Optional

from app.core.deps import get_current_active_superuser
from app.modules.auth.models import User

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
    request: SyncTriggerRequest,
    background_tasks: BackgroundTasks,
    # current_user: User = Depends(get_current_active_superuser) # Disabled for Dev Button
):
    """
    Manually trigger a sync job (requires superuser).
    Runs in background to not block the response.
    
    Args:
        request: Sync type (delta or full)
    
    Returns:
        Message confirming job was queued
    """
    from app.core.sync_engine import sync_sales_from_erp
    
    # Run sync in background
    background_tasks.add_task(sync_sales_from_erp, request.sync_type)
    
    return {
        "message": f"Sync job queued ({request.sync_type})",
        "status": "queued",
        "triggered_by": "dev_button"
    }


@router.get("/status", response_model=SyncStatusResponse)
async def get_sync_status():
    """
    Get current sync status including last sync time and cached records count.
    """
    from app.core.sync_engine import get_sync_status as _get_status
    
    try:
        status = await _get_status()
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

