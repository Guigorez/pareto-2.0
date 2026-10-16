"""
Sync Router - Manual Sync and Status Endpoints
===============================================

Provides API endpoints for:
- Manual sync trigger (requires admin auth)
- Sync status monitoring
"""

import time
from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from app.core.context import company_context
from sqlalchemy.ext.asyncio import AsyncSession

from pydantic import BaseModel

from app.core.capability_guard import require_capability
from app.core.database import async_session_factory
from app.core.dependencies import get_tenant_db
from app.core.jobs import (
    create_job,
    get_job,
    list_jobs,
    mark_job_completed,
    mark_job_failed,
    mark_job_running,
)
from app.core.time import utcnow
from app.modules.audit.service import audit_request_context, record_audit_event

router = APIRouter()





class SyncStatusResponse(BaseModel):
    """Response for sync status endpoint."""
    last_sync: Optional[str]
    next_sync: Optional[str]
    total_cached_sales: int
    status: str





@router.post("/resync-range")
async def resync_range(
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_tenant_db),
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
    await require_capability(request, db, "sales.sync", allow_any_active_team=True)
    from app.core.sync_engine import sync_sales_range

    if start_date > end_date:
        raise HTTPException(status_code=400, detail="start_date deve ser anterior ou igual a end_date")

    max_days = 365 * 3
    if (end_date - start_date).days > max_days:
        raise HTTPException(status_code=400, detail=f"Intervalo máximo permitido: {max_days} dias")

    company = request.state.company
    company_id = company["id"]

    job = await create_job(
        db,
        company_id=company_id,
        job_type="sales_sync",
        params={
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "include_cancellations": include_cancellations,
        },
    )
    await db.commit()
    job_id = job.id

    async def sync_wrapper():
        token = company_context.set(company)
        try:
            async with async_session_factory() as job_db:
                await mark_job_running(job_db, job_id)
                await job_db.commit()

            await sync_sales_range(
                company_id,
                start_date,
                end_date,
                include_cancellations=include_cancellations,
            )

            async with async_session_factory() as job_db:
                await mark_job_completed(job_db, job_id, result={"status": "completed"})
                await job_db.commit()
        except Exception as exc:
            async with async_session_factory() as job_db:
                await mark_job_failed(job_db, job_id, error=str(exc))
                await job_db.commit()
        finally:
            company_context.reset(token)

    background_tasks.add_task(sync_wrapper)

    record_audit_event(
        db,
        company_id=company_id,
        action="sales.sync_queued",
        entity_type="sales_sync",
        entity_label_snapshot=f"{start_date.isoformat()} to {end_date.isoformat()}",
        changes={
            "start_date": start_date,
            "end_date": end_date,
            "include_cancellations": include_cancellations,
            "job_id": job_id,
        },
        metadata={"trigger": "manual", "status": "queued", "job_id": job_id},
        **audit_request_context(request),
    )

    return {
        "message": f"Re-sync em fila: {start_date} até {end_date}",
        "status": "queued",
        "job_id": job_id,
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "include_cancellations": include_cancellations,
    }


@router.post("/reconcile-recent")
async def reconcile_recent_sales(
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_tenant_db),
    lookback_days: int = Query(
        60,
        ge=7,
        le=365,
        description="Quantidade de dias recentes a reconciliar com o ERP",
    ),
):
    """Queue a protected reconciliation of recent sales for the active company."""

    await require_capability(request, db, "sales.sync", allow_any_active_team=True)

    company = request.state.company
    company_id = company["id"]
    end_date = utcnow().date()
    start_date = end_date - timedelta(days=lookback_days)

    job = await create_job(
        db,
        company_id=company_id,
        job_type="sales_reconciliation",
        params={
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "lookback_days": lookback_days,
            "include_cancellations": True,
        },
    )
    await db.commit()
    job_id = job.id

    async def reconciliation_wrapper():
        from app.core.sync_engine import sync_sales_range

        token = company_context.set(company)
        try:
            async with async_session_factory() as job_db:
                await mark_job_running(job_db, job_id)
                await job_db.commit()

            await sync_sales_range(
                company_id,
                start_date,
                end_date,
                include_cancellations=True,
            )

            async with async_session_factory() as job_db:
                await mark_job_completed(job_db, job_id, result={"status": "completed"})
                await job_db.commit()
        except Exception as exc:
            async with async_session_factory() as job_db:
                await mark_job_failed(job_db, job_id, error=str(exc))
                await job_db.commit()
        finally:
            company_context.reset(token)

    background_tasks.add_task(reconciliation_wrapper)

    record_audit_event(
        db,
        company_id=company_id,
        action="sales.reconciliation_queued",
        entity_type="sales_sync",
        entity_label_snapshot=f"{start_date.isoformat()} to {end_date.isoformat()}",
        changes={
            "start_date": start_date,
            "end_date": end_date,
            "lookback_days": lookback_days,
            "include_cancellations": True,
            "job_id": job_id,
        },
        metadata={"trigger": "manual", "status": "queued", "job_id": job_id},
        **audit_request_context(request),
    )

    return {
        "message": "Reconciliação de vendas colocada na fila.",
        "status": "queued",
        "job_id": job_id,
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "lookback_days": lookback_days,
        "include_cancellations": True,
    }


@router.get("/jobs")
async def list_sync_jobs(
    request: Request,
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_tenant_db),
):
    """List recent background sync jobs for the active company."""
    company_id = request.state.company["id"]
    jobs = await list_jobs(db, company_id=company_id, limit=limit)
    return [job.model_dump() for job in jobs]


@router.get("/jobs/{job_id}")
async def get_sync_job_status(
    job_id: str,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Get real-time execution status of a specific background sync job."""
    company_id = request.state.company["id"]
    job = await get_job(db, company_id=company_id, job_id=job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Trabalho de sincronização não encontrado.")
    return job.model_dump()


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

