"""
Inventory Sync Router
=====================

Provides API endpoints for:
- Manual inventory sync trigger
- Inventory sync status
"""

from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.context import company_context


from app.core.dependencies import get_tenant_db as get_async_session
from app.core.capability_guard import require_capability
from app.modules.audit.service import audit_request_context, record_audit_event

router = APIRouter()


class InventorySyncStatusResponse(BaseModel):
    last_sync: Optional[str]
    total_items: int
    total_value: float
    status: str


@router.post("/trigger")
async def trigger_inventory_sync(
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_async_session),
):
    """
    Manually trigger inventory sync (requires superuser).
    """
    await require_capability(request, db, "inventory.sync", allow_any_active_team=True)
    from app.core.sync_engine import sync_inventory_from_erp
    
    company = request.state.company
    company_id = company["id"]

    async def sync_wrapper():
        token = company_context.set(company)
        try:
            await sync_inventory_from_erp(company_id)
        finally:
            company_context.reset(token)

    background_tasks.add_task(sync_wrapper)

    record_audit_event(
        db,
        company_id=company_id,
        action="inventory.sync_queued",
        entity_type="inventory_sync",
        entity_label_snapshot="ERP inventory",
        metadata={"trigger": "manual", "status": "queued"},
        **audit_request_context(request),
    )

    
    return {
        "message": "Inventory sync queued",
        "status": "queued",
        "triggered_by": "manual_trigger"
    }


@router.get("/status", response_model=InventorySyncStatusResponse)
async def get_inventory_sync_status(
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """
    Get current inventory sync status.
    """
    company_id = request.state.company["id"]
    try:
        # Last sync
        result = await db.execute(
            text("SELECT MAX(synced_at) FROM inventory_history WHERE company_id = :company_id"),
            {"company_id": company_id}
        )
        last_sync = result.scalar()
        
        # Current stats (excluding hidden parts and virtual kits from physical stock valuation)
        result = await db.execute(
            text("""
                SELECT COUNT(*), COALESCE(SUM(i.quantity * i.cost_price), 0.0)
                FROM inventory i
                LEFT JOIN product_profiles p
                    ON p.company_id = i.company_id AND TRIM(p.product_sku) = TRIM(i.sku)
                WHERE i.company_id = :company_id
                  AND COALESCE(p.is_hidden, false) = false
                  AND COALESCE(p.is_virtual_kit, false) = false
            """),
            {"company_id": company_id}
        )
        row = result.fetchone()
        total_items = row[0] if row else 0
        total_value = float(row[1] or 0.0) if row else 0.0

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
