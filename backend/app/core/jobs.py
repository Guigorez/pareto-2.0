"""
Persistent Job Tracker for Pareto ERP.
Replaces in-memory job dictionaries with PostgreSQL persistence on Neon.
Provides structured progress, error tracking, and multi-tenant isolation.
"""

from __future__ import annotations

from datetime import datetime
import json
from typing import Any, List, Optional
import uuid

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class SystemJob(SQLModel, table=True):
    """Persistent background job tracked across serverless instances."""

    __tablename__ = "system_jobs"

    id: str = Field(
        default_factory=lambda: uuid.uuid4().hex,
        primary_key=True,
        max_length=64,
        description="Unique job identifier",
    )
    company_id: int = Field(
        index=True,
        nullable=False,
        description="Tenant company ID for multi-tenant isolation",
    )
    job_type: str = Field(
        index=True,
        max_length=64,
        nullable=False,
        description="Job category identifier (e.g., sales_sync, report_export)",
    )
    status: str = Field(
        default="queued",
        index=True,
        max_length=32,
        nullable=False,
        description="Execution state: queued, running, completed, failed, cancelled",
    )
    progress: int = Field(
        default=0,
        nullable=False,
        description="Progress percentage (0 - 100)",
    )
    params: Optional[str] = Field(
        default=None,
        description="JSON serialized input parameters",
    )
    result: Optional[str] = Field(
        default=None,
        description="JSON serialized output result or summary",
    )
    error_message: Optional[str] = Field(
        default=None,
        description="Error description if status is failed",
    )
    created_at: datetime = Field(
        default_factory=utcnow,
        nullable=False,
        index=True,
    )
    started_at: Optional[datetime] = Field(default=None)
    completed_at: Optional[datetime] = Field(default=None)
    expires_at: Optional[datetime] = Field(default=None)


async def create_job(
    db: AsyncSession,
    company_id: int,
    job_type: str,
    params: Optional[dict[str, Any]] = None,
) -> SystemJob:
    """Create a new job in queued state."""
    job = SystemJob(
        company_id=company_id,
        job_type=job_type,
        status="queued",
        progress=0,
        params=json.dumps(params, default=str) if params else None,
        created_at=utcnow(),
    )
    db.add(job)
    await db.flush()
    return job


async def mark_job_running(db: AsyncSession, job_id: str) -> Optional[SystemJob]:
    """Transition job to running state."""
    stmt = select(SystemJob).where(SystemJob.id == job_id)
    res = await db.execute(stmt)
    job = res.scalars().first()
    if job:
        job.status = "running"
        job.started_at = utcnow()
        await db.flush()
    return job


async def update_job_progress(
    db: AsyncSession,
    job_id: str,
    progress: int,
) -> Optional[SystemJob]:
    """Update progress percentage of an ongoing job."""
    stmt = select(SystemJob).where(SystemJob.id == job_id)
    res = await db.execute(stmt)
    job = res.scalars().first()
    if job:
        job.progress = max(0, min(100, progress))
        await db.flush()
    return job


async def mark_job_completed(
    db: AsyncSession,
    job_id: str,
    result: Optional[dict[str, Any]] = None,
) -> Optional[SystemJob]:
    """Mark job as successfully finished."""
    stmt = select(SystemJob).where(SystemJob.id == job_id)
    res = await db.execute(stmt)
    job = res.scalars().first()
    if job:
        job.status = "completed"
        job.progress = 100
        job.completed_at = utcnow()
        if result is not None:
            job.result = json.dumps(result, default=str)
        await db.flush()
    return job


async def mark_job_failed(
    db: AsyncSession,
    job_id: str,
    error: str,
) -> Optional[SystemJob]:
    """Mark job as failed with error details."""
    stmt = select(SystemJob).where(SystemJob.id == job_id)
    res = await db.execute(stmt)
    job = res.scalars().first()
    if job:
        job.status = "failed"
        job.completed_at = utcnow()
        job.error_message = error
        await db.flush()
    return job


async def get_job(
    db: AsyncSession,
    company_id: int,
    job_id: str,
) -> Optional[SystemJob]:
    """Retrieve job by ID enforcing tenant isolation."""
    stmt = select(SystemJob).where(
        SystemJob.id == job_id,
        SystemJob.company_id == company_id,
    )
    res = await db.execute(stmt)
    return res.scalars().first()


async def list_jobs(
    db: AsyncSession,
    company_id: int,
    job_type: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 50,
) -> List[SystemJob]:
    """List recent jobs for a company with optional filters."""
    stmt = select(SystemJob).where(SystemJob.company_id == company_id)
    if job_type:
        stmt = stmt.where(SystemJob.job_type == job_type)
    if status:
        stmt = stmt.where(SystemJob.status == status)
    stmt = stmt.order_by(desc(SystemJob.created_at)).limit(limit)
    res = await db.execute(stmt)
    return list(res.scalars().all())
