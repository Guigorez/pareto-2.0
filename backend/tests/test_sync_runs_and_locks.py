"""Tests for distributed sync lock and sync_runs persistence.
============================================================
"""

from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import SQLModel

from app.core.sync_lock import (
    SyncLockAcquisitionError,
    acquire_sync_lock,
    record_sync_run_finish,
    record_sync_run_start,
)
from app.core.time import utcnow
from app.modules.sales.models import SyncLock, SyncRun


@pytest.fixture
async def sqlite_session_factory():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(SyncLock.__table__.create)
        await conn.run_sync(SyncRun.__table__.create)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    with patch("app.core.sync_lock.async_session_factory", session_factory), \
         patch("app.core.database.async_session_factory", session_factory):
        yield session_factory
    await engine.dispose()


@pytest.mark.anyio
async def test_acquire_sync_lock_lifecycle_and_reentrancy(sqlite_session_factory):
    """Lock is acquired, blocks concurrent acquisition with different owner, and releases on exit."""
    lock_key = "test_lock_lifecycle"

    async with acquire_sync_lock(lock_key, ttl_seconds=60, owner="proc_alpha") as owner:
        assert owner == "proc_alpha"

        # Concurrently attempting to acquire with another owner must raise SyncLockAcquisitionError
        with pytest.raises(SyncLockAcquisitionError) as exc_info:
            async with acquire_sync_lock(lock_key, ttl_seconds=60, owner="proc_beta"):
                pass
        assert "held by owner 'proc_alpha'" in str(exc_info.value)

    # After exiting the block, the lock must be released
    async with sqlite_session_factory() as session:
        stmt = select(SyncLock).where(SyncLock.lock_key == lock_key)
        res = await session.execute(stmt)
        assert res.scalar_one_or_none() is None

    # Another process can now acquire it without error
    async with acquire_sync_lock(lock_key, ttl_seconds=60, owner="proc_beta") as owner2:
        assert owner2 == "proc_beta"


@pytest.mark.anyio
async def test_acquire_sync_lock_reclaims_expired_lease(sqlite_session_factory):
    """An expired lock lease is automatically reclaimed by a new owner."""
    lock_key = "test_lock_expired"
    past = utcnow() - timedelta(seconds=120)

    # Insert a stale/expired lock directly into the database
    async with sqlite_session_factory() as session:
        stale_lock = SyncLock(
            lock_key=lock_key,
            owner="crashed_proc",
            acquired_at=past - timedelta(seconds=60),
            expires_at=past,
        )
        session.add(stale_lock)
        await session.commit()

    # Attempting to acquire must succeed by reclaiming the expired lock
    async with acquire_sync_lock(lock_key, ttl_seconds=60, owner="new_proc") as owner:
        assert owner == "new_proc"

        async with sqlite_session_factory() as session:
            stmt = select(SyncLock).where(SyncLock.lock_key == lock_key)
            res = await session.execute(stmt)
            active = res.scalar_one_or_none()
            assert active is not None
            assert active.owner == "new_proc"


@pytest.mark.anyio
async def test_sync_runs_recording_start_and_finish(sqlite_session_factory):
    """SyncRun records start as running and update accurately on finish."""
    run_id = await record_sync_run_start(
        sync_type="delta",
        company_id=1,
        triggered_by="cron",
        metadata={"scope": "recent"},
    )
    assert isinstance(run_id, int)

    async with sqlite_session_factory() as session:
        run = await session.get(SyncRun, run_id)
        assert run is not None
        assert run.status == "running"
        assert run.sync_type == "delta"

    # Finish run with success
    await record_sync_run_finish(
        run_id=run_id,
        status="success",
        records_synced=150,
        records_updated=25,
        additional_metadata={"completed": True},
    )

    async with sqlite_session_factory() as session:
        updated_run = await session.get(SyncRun, run_id)
        assert updated_run is not None
        assert updated_run.status == "success"
        assert updated_run.records_synced == 150
        assert updated_run.records_updated == 25
        assert updated_run.duration_seconds is not None
        assert "completed" in updated_run.run_metadata


@pytest.mark.anyio
async def test_scheduler_sync_sales_records_partial_failure(sqlite_session_factory):
    """When some companies fail and others succeed, sync_runs captures status 'partial'."""
    from app.core.scheduler import sync_sales_all_companies

    # Mock DB companies query
    class MockResult:
        def fetchall(self):
            return [(101, "company-alpha"), (102, "company-beta")]
        def keys(self):
            return ["id", "slug"]

    async def mock_execute(stmt):
        return MockResult()

    class MockAsyncSession:
        async def execute(self, stmt):
            return await mock_execute(stmt)

    async def mock_get_async_session():
        yield MockAsyncSession()

    async def mock_sync_sales(company_id, sync_type="delta", target_date=None):
        if company_id == 101:
            return 42
        raise RuntimeError("ERP timeout for company 102")

    with patch("app.core.scheduler.get_async_session", mock_get_async_session), \
         patch("app.core.sync_engine.sync_sales_from_erp", side_effect=mock_sync_sales):

        summary = await sync_sales_all_companies(sync_type="delta", triggered_by="unit_test")
        assert summary["status"] == "partial"
        assert summary["records_synced"] == 42
        assert summary["companies"]["company-alpha"]["status"] == "success"
        assert summary["companies"]["company-beta"]["status"] == "failed"
        assert "ERP timeout" in summary["companies"]["company-beta"]["error"]
