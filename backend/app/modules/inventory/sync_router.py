"""
Inventory Sync Router
=====================

Provides API endpoints for:
- Manual inventory sync trigger
- Inventory sync status
"""

import time
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends
from pydantic import BaseModel

from app.core.deps import get_current_active_superuser
from app.modules.auth.models import User
from app.core.database import get_async_session
from sqlalchemy import text

router = APIRouter()


class InventorySyncStatusResponse(BaseModel):
    last_sync: Optional[str]
    total_items: int
    total_value: float
    status: str


@router.post("/trigger")
async def trigger_inventory_sync(
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_active_superuser)
):
    """
    Manually trigger inventory sync (requires superuser).
    """
    from app.core.sync_engine import sync_inventory_from_erp
    
    background_tasks.add_task(sync_inventory_from_erp)
    
    return {
        "message": "Inventory sync queued",
        "status": "queued",
        "triggered_by": current_user.email
    }


@router.get("/status", response_model=InventorySyncStatusResponse)
async def get_inventory_sync_status():
    """
    Get current inventory sync status.
    """
    async for db in get_async_session():
        try:
            # Last sync
            result = await db.execute(text("SELECT MAX(synced_at) FROM inventory_history"))
            last_sync = result.scalar()
            
            # Current stats
            result = await db.execute(text("SELECT COUNT(*), SUM(quantity * cost_price) FROM inventory"))
            row = result.fetchone()
            total_items = row[0] if row else 0
            total_value = row[1] if row else 0.0
            
            return {
                "last_sync": last_sync.isoformat() if last_sync else None,
                "total_items": total_items or 0,
                "total_value": total_value or 0.0,
                "status": "healthy"
            }
        except Exception as e:
            return {
                "last_sync": None,
                "total_items": 0,
                "total_value": 0.0,
                "status": f"error: {str(e)}"
            }
        
        # Exit after first item (async generator)
        break
