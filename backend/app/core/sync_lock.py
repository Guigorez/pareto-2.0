"""Distributed lock and execution tracking for ERP synchronization.
==================================================================

Provides:
1. Distributed lease lock backed by `sync_locks` table to serialize sync operations.
2. Helper functions to persist and update `sync_runs` records.
"""

from __future__ import annotations

import json
import logging
import os
import uuid
from contextlib import asynccontextmanager
from datetime import timedelta, timezone
from typing import Any, AsyncIterator, Optional

from sqlalchemy import delete, select, text

from app.core.database import async_session_factory
from app.core.time import utcnow
from app.modules.sales.models import SyncLock, SyncRun

logger = logging.getLogger(__name__)


class SyncLockAcquisitionError(RuntimeError):
    """Raised when a distributed sync lock cannot be acquired because another job holds it."""
    pass


def _is_postgres_session(session) -> bool:
    try:
        bind = session.get_bind()
        dialect = getattr(getattr(bind, "dialect", None), "name", None)
        if dialect:
            return dialect == "postgresql"
        return "postgresql" in str(getattr(bind, "url", ""))
    except Exception:
        return False


@asynccontextmanager
async def acquire_sync_lock(
    lock_key: str,
    ttl_seconds: int = 600,
    owner: Optional[str] = None,
) -> AsyncIterator[str]:
    """Acquire a distributed database lock with an automatic expiration lease.

    If the lock is held by another active process, raises ``SyncLockAcquisitionError``.
    If an expired lock row is encountered, it is reclaimed.
    On exit (normal or exception), the lock is released if owned by this process.
    """
    now = utcnow()
    expires_at = now + timedelta(seconds=ttl_seconds)
    resolved_owner = owner or f"pid_{os.getpid()}_{uuid.uuid4().hex[:8]}"

    async with async_session_factory() as session:
        if _is_postgres_session(session):
            # Single atomic upsert: inserts a new lease or reclaims an expired /
            # same-owner lease. A concurrent active owner yields no row.
            acquire_stmt = text(
                """
                INSERT INTO sync_locks (lock_key, owner, acquired_at, expires_at)
                VALUES (:lock_key, :owner, :acquired_at, :expires_at)
                ON CONFLICT (lock_key) DO UPDATE SET
                    owner = EXCLUDED.owner,
                    acquired_at = EXCLUDED.acquired_at,
                    expires_at = EXCLUDED.expires_at
                WHERE sync_locks.expires_at <= :now
                   OR sync_locks.owner = :owner
                RETURNING owner
                """
            )
            result = await session.execute(
                acquire_stmt,
                {
                    "lock_key": lock_key,
                    "owner": resolved_owner,
                    "acquired_at": now,
                    "expires_at": expires_at,
                    "now": now,
                },
            )
            acquired_owner = result.scalar_one_or_none()
            if acquired_owner == resolved_owner:
                await session.commit()
                logger.info(
                    "sync_lock_acquired",
                    extra={"lock_key": lock_key, "owner": resolved_owner},
                )
            else:
                await session.rollback()
                current_result = await session.execute(
                    select(SyncLock).where(SyncLock.lock_key == lock_key)
                )
                current_lock = current_result.scalar_one_or_none()
                if current_lock is not None:
                    lock_exp = current_lock.expires_at
                    if lock_exp.tzinfo is None:
                        lock_exp = lock_exp.replace(tzinfo=timezone.utc)
                    raise SyncLockAcquisitionError(
                        f"Sync lock '{lock_key}' is held by owner '{current_lock.owner}' "
                        f"until {lock_exp.isoformat()}."
                    )
                raise SyncLockAcquisitionError(
                    f"Sync lock '{lock_key}' could not be acquired."
                )
        else:
            # SQLite (tests/dev) fallback preserving the original ORM flow.
            stmt = select(SyncLock).where(SyncLock.lock_key == lock_key)
            result = await session.execute(stmt)
            current_lock = result.scalar_one_or_none()

            if current_lock is not None:
                lock_exp = current_lock.expires_at
                if lock_exp.tzinfo is None:
                    lock_exp = lock_exp.replace(tzinfo=timezone.utc)
                cmp_now = now if now.tzinfo is not None else now.replace(tzinfo=timezone.utc)

                if lock_exp > cmp_now and current_lock.owner != resolved_owner:
                    raise SyncLockAcquisitionError(
                        f"Sync lock '{lock_key}' is held by owner '{current_lock.owner}' "
                        f"until {lock_exp.isoformat()}."
                    )

                current_lock.owner = resolved_owner
                current_lock.acquired_at = now
                current_lock.expires_at = expires_at
                await session.commit()
                logger.info(
                    "sync_lock_reclaimed",
                    extra={"lock_key": lock_key, "owner": resolved_owner},
                )
            else:
                new_lock = SyncLock(
                    lock_key=lock_key,
                    owner=resolved_owner,
                    acquired_at=now,
                    expires_at=expires_at,
                )
                session.add(new_lock)
                await session.commit()
                logger.info(
                    "sync_lock_acquired",
                    extra={"lock_key": lock_key, "owner": resolved_owner},
                )

    try:
        yield resolved_owner
    finally:
        # Release lock
        async with async_session_factory() as session:
            try:
                del_stmt = delete(SyncLock).where(
                    SyncLock.lock_key == lock_key,
                    SyncLock.owner == resolved_owner,
                )
                await session.execute(del_stmt)
                await session.commit()
                logger.info("sync_lock_released", extra={"lock_key": lock_key, "owner": resolved_owner})
            except Exception as e:
                logger.warning("sync_lock_release_failed", extra={"lock_key": lock_key, "error": str(e)})


async def record_sync_run_start(
    sync_type: str,
    company_id: Optional[int] = None,
    triggered_by: str = "cron",
    metadata: Optional[dict[str, Any]] = None,
) -> int:
    """Create a new running sync_runs record and return its primary key ID."""
    async with async_session_factory() as session:
        run = SyncRun(
            company_id=company_id,
            sync_type=sync_type,
            status="running",
            started_at=utcnow(),
            triggered_by=triggered_by,
            run_metadata=json.dumps(metadata) if metadata else None,
        )
        session.add(run)
        await session.commit()
        await session.refresh(run)
        return run.id  # type: ignore


async def record_sync_run_finish(
    run_id: int,
    status: str,  # success, failed, partial
    records_synced: int = 0,
    records_updated: int = 0,
    records_failed: int = 0,
    error_detail: Optional[str] = None,
    additional_metadata: Optional[dict[str, Any]] = None,
) -> None:
    """Update a sync_runs record upon completion or failure."""
    finished_at = utcnow()
    async with async_session_factory() as session:
        run = await session.get(SyncRun, run_id)
        if not run:
            return

        run.status = status
        run.finished_at = finished_at
        started = run.started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        fin = finished_at if finished_at.tzinfo is not None else finished_at.replace(tzinfo=timezone.utc)
        run.duration_seconds = round((fin - started).total_seconds(), 2)
        run.records_synced = records_synced
        run.records_updated = records_updated
        run.records_failed = records_failed
        run.error_detail = error_detail

        if additional_metadata:
            existing_meta = json.loads(run.run_metadata) if run.run_metadata else {}
            existing_meta.update(additional_metadata)
            run.run_metadata = json.dumps(existing_meta)

        await session.commit()
