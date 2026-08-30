"""Tests for the durable audit event foundation."""

from __future__ import annotations

import asyncio
import json

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import select

from app.core.company import Company
from app.core.request_context import resolve_request_id
from app.modules.audit.models import AuditEvent
from app.modules.audit.sanitizer import REDACTED, dumps_sanitized, sanitize_value
from app.modules.audit.service import record_audit_event


def test_sanitizer_redacts_nested_secrets_and_bounds_large_values() -> None:
    value = sanitize_value(
        {
            "headers": {"Authorization": "Bearer super-secret-token"},
            "credentials": {"password": "do-not-store"},
            "changes": {"name": "Clara"},
            "large": "x" * 2_100,
        }
    )

    assert value["headers"]["Authorization"] == REDACTED
    assert value["credentials"]["password"] == REDACTED
    assert value["changes"]["name"] == "Clara"
    assert len(value["large"]) == 2_001
    assert REDACTED in dumps_sanitized(value)


def test_request_id_accepts_safe_upstream_ids_and_replaces_invalid_values() -> None:
    assert resolve_request_id("render-request-123") == "render-request-123"
    generated = resolve_request_id("bad value from an untrusted header")
    assert generated != "bad value from an untrusted header"
    assert len(generated) == 36


def test_record_audit_event_is_transactional_and_entity_independent() -> None:
    asyncio.run(_exercise_audit_event())


async def _exercise_audit_event() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(Company.__table__.create)
        await connection.run_sync(AuditEvent.__table__.create)

    async with sessions() as session:
        session.add(
            Company(
                id=1,
                slug="audit-company",
                name="Audit Company",
                erp_server="unused",
                erp_database="unused",
                erp_user="unused",
                erp_password="unused",
                schema_name="public",
            )
        )
        await session.flush()

        event = record_audit_event(
            session,
            company_id=1,
            actor_type="user",
            actor_id="user-1",
            actor_name_snapshot="Clara",
            action="task.deleted",
            entity_type="task",
            entity_id=182,
            entity_label_snapshot="Publicar campanha",
            changes={"title": {"before": "Publicar", "after": None}},
            metadata={"Authorization": "Bearer should-not-persist"},
            request_id="request-123",
        )

        assert event.id is None
        assert event.entity_id == "182"
        assert event.changes_json is not None
        assert event.metadata_json is not None
        assert "should-not-persist" not in event.metadata_json

        await session.commit()

    async with sessions() as session:
        stored = (
            await session.execute(
                select(AuditEvent).where(
                    AuditEvent.company_id == 1,
                    AuditEvent.entity_type == "task",
                    AuditEvent.entity_id == "182",
                )
            )
        ).scalar_one()
        assert stored.action == "task.deleted"
        assert stored.actor_id == "user-1"
        assert json.loads(stored.changes_json)["title"]["before"] == "Publicar"

        record_audit_event(
            session,
            company_id=1,
            actor_type="cron",
            action="integration.sync_started",
            entity_type="integration",
            entity_id="erp",
        )
        await session.rollback()

        persisted_count = (
            await session.execute(
                select(AuditEvent).where(AuditEvent.company_id == 1)
            )
        ).scalars().all()
        assert len(persisted_count) == 1

    assert all(
        foreign_key.target_fullname != "tasks.id"
        for foreign_key in AuditEvent.__table__.foreign_keys
    )
    await engine.dispose()
