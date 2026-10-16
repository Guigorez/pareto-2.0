"""
Tests for SystemJob persistent background job tracker.
"""

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlmodel import SQLModel

from app.core.jobs import (
    SystemJob,
    create_job,
    get_job,
    list_jobs,
    mark_job_completed,
    mark_job_failed,
    mark_job_running,
    update_job_progress,
)


@pytest.fixture
async def async_db():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: SQLModel.metadata.create_all(
                sync_conn, tables=[SystemJob.__table__]
            )
        )

    session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_maker() as session:
        yield session

    await engine.dispose()


@pytest.mark.anyio
async def test_job_full_lifecycle(async_db: AsyncSession):
    company_id = 42

    # 1. Create Job
    job = await create_job(
        async_db,
        company_id=company_id,
        job_type="sales_sync",
        params={"start_date": "2026-01-01", "end_date": "2026-01-31"},
    )
    assert job.id is not None
    assert job.status == "queued"
    assert job.progress == 0
    assert job.company_id == company_id

    # 2. Mark running
    running_job = await mark_job_running(async_db, job.id)
    assert running_job is not None
    assert running_job.status == "running"
    assert running_job.started_at is not None

    # 3. Update progress
    updated = await update_job_progress(async_db, job.id, 55)
    assert updated.progress == 55

    # 4. Mark completed
    completed = await mark_job_completed(async_db, job.id, result={"records_synced": 1500})
    assert completed.status == "completed"
    assert completed.progress == 100
    assert completed.completed_at is not None
    assert "1500" in completed.result

    # 5. Fetch job with tenant isolation
    fetched = await get_job(async_db, company_id=company_id, job_id=job.id)
    assert fetched is not None
    assert fetched.id == job.id

    # 6. Tenant isolation: Different company must get None
    other_tenant = await get_job(async_db, company_id=999, job_id=job.id)
    assert other_tenant is None


@pytest.mark.anyio
async def test_job_failure_tracking(async_db: AsyncSession):
    company_id = 10
    job = await create_job(async_db, company_id=company_id, job_type="report_export")
    await mark_job_running(async_db, job.id)
    failed = await mark_job_failed(async_db, job.id, error="Remote ERP timed out after 30s")

    assert failed.status == "failed"
    assert failed.error_message == "Remote ERP timed out after 30s"
    assert failed.completed_at is not None

    # List jobs
    jobs = await list_jobs(async_db, company_id=company_id, status="failed")
    assert len(jobs) == 1
    assert jobs[0].id == job.id
