"""Tests for purchase operation chat, identity, idempotency, permissions, and notifications."""

from __future__ import annotations

import asyncio
import contextlib
from datetime import timedelta
import json
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

import pytest
from fastapi import HTTPException, Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.company import Company
from app.modules.auth.models import Team, TeamCompany, TeamMember
from app.core.realtime import RealtimeHub, create_realtime_ticket
from app.core.time import utcnow
from app.modules.audit.models import AuditEvent
from app.modules.notifications.models import Notification
from app.modules.notifications.router import list_notifications
from app.modules.purchase.models import ImportOperation, OperationNote
from app.modules.purchase.chat_realtime import OPERATION_CHAT_CHANNEL
from app.modules.organization.models import (
    AccessCapability,
    AccessRole,
    AccessRoleCapability,
    CoverageAssignment,
    CoveragePlan,
    OperationalResponsibility,
    OrganizationFunction,
    OrganizationTeamMembership,
    ResponsibilityCapability,
    UserAccessRoleAssignment,
    UserResponsibilityAssignment,
)
from app.modules.purchase.router_operation import (
    _get_users_profile_map,
    _note_event,
    _operation_note_response,
    check_user_operation_access,
    create_note,
    get_notes_counts,
    list_mentionable_users,
    list_notes,
    operation_notes_websocket,
    update_note,
)
from app.modules.purchase.schemas import OperationNoteCreate


class MockRequest:
    def __init__(self, user: dict[str, Any], company: dict[str, Any]) -> None:
        self.state = SimpleNamespace(user=user, company=company)


class FakeWebSocket:
    def __init__(self, *, fail: bool = False) -> None:
        self.fail = fail
        self.events: list[dict[str, Any]] = []

    async def send_json(self, event: dict[str, Any]) -> None:
        if self.fail:
            raise RuntimeError("closed")
        self.events.append(event)


from sqlalchemy.pool import StaticPool


async def _setup_sqlite_engine():
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(Team.__table__.create)
        await conn.run_sync(TeamMember.__table__.create)
        await conn.run_sync(TeamCompany.__table__.create)
        await conn.run_sync(ImportOperation.__table__.create)
        await conn.run_sync(OperationNote.__table__.create)
        await conn.run_sync(Notification.__table__.create)
        await conn.run_sync(AuditEvent.__table__.create)
        for model in (
            OrganizationFunction,
            AccessCapability,
            AccessRole,
            AccessRoleCapability,
            CoveragePlan,
            CoverageAssignment,
            OperationalResponsibility,
            OrganizationTeamMembership,
            ResponsibilityCapability,
            UserAccessRoleAssignment,
            UserResponsibilityAssignment,
        ):
            await conn.run_sync(model.__table__.create)
        await conn.execute(
            text(
                'CREATE TABLE "user" ('
                'id VARCHAR PRIMARY KEY, '
                'name VARCHAR, '
                'email VARCHAR, '
                'image VARCHAR, '
                'nickname VARCHAR, '
                'is_active BOOLEAN DEFAULT 1'
                ')'
            )
        )
        await conn.execute(
            text(
                'CREATE TABLE "user_companies" ('
                'user_id VARCHAR, '
                'company_id INTEGER, '
                'PRIMARY KEY (user_id, company_id)'
                ')'
            )
        )
    return engine, session_factory


@pytest.mark.asyncio
async def test_user_profile_resolution_by_id_and_homonyms() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        await session.execute(
            text(
                'INSERT INTO "user" (id, name, email, image, nickname) VALUES '
                '(:u1, :n1, :e1, :img1, :nick1), '
                '(:u2, :n2, :e2, :img2, :nick2), '
                '(:u3, :n3, :e3, :img3, :nick3)'
            ),
            {
                "u1": "user-uuid-1",
                "n1": "Carlos Silva",
                "e1": "carlos.silva@animoshop.com.br",
                "img1": "https://cdn.example.com/carlos1.jpg",
                "nick1": "carlos1",
                "u2": "user-uuid-2",
                "n2": "Carlos Silva",
                "e2": "carlos.silva2@animoshop.com.br",
                "img2": "https://cdn.example.com/carlos2.jpg",
                "nick2": "carlos2",
                "u3": "user-uuid-3",
                "n3": "Ana Souza",
                "e3": "ana.souza@animoshop.com.br",
                "img3": None,
                "nick3": "ana",
            },
        )
        await session.commit()

    async with session_factory() as session:
        profiles = await _get_users_profile_map(
            session, {"user-uuid-1", "user-uuid-2", "user-uuid-3", "unknown-user"}
        )

        assert "user-uuid-1" in profiles
        assert profiles["user-uuid-1"]["name"] == "Carlos Silva"
        assert profiles["user-uuid-1"]["avatar"] == "https://cdn.example.com/carlos1.jpg"

        assert "user-uuid-2" in profiles
        assert profiles["user-uuid-2"]["name"] == "Carlos Silva"
        assert profiles["user-uuid-2"]["avatar"] == "https://cdn.example.com/carlos2.jpg"

        assert "user-uuid-3" in profiles
        assert profiles["user-uuid-3"]["name"] == "Ana Souza"
        assert profiles["user-uuid-3"]["avatar"] is None

        assert "unknown-user" not in profiles

    await engine.dispose()


def test_operation_note_response_utc_formatting_and_avatar() -> None:
    now = utcnow()
    note = OperationNote(
        id=10,
        operation_id=1,
        author_id="user-uuid-1",
        author_name="Carlos Silva",
        content="Container carregado",
        category="logistica",
        mentions="[]",
        client_id="client-abc",
        created_at=now,
        edited_at=now + timedelta(seconds=10),
    )

    resp = _operation_note_response(
        note,
        author_avatar="https://cdn.example.com/carlos1.jpg",
        author_name="Carlos Silva Atualizado",
    )

    resp_dump = resp.model_dump(mode="json")
    assert resp_dump["author_avatar"] == "https://cdn.example.com/carlos1.jpg"
    assert resp_dump["author_name"] == "Carlos Silva Atualizado"
    assert resp_dump["client_id"] == "client-abc"
    assert resp_dump["created_at"].endswith("Z")
    assert resp_dump["edited_at"] is not None and resp_dump["edited_at"].endswith("Z")

    event = _note_event(
        "message.created",
        note,
        author_avatar="https://cdn.example.com/carlos1.jpg",
        author_name="Carlos Silva Atualizado",
    )
    assert event["type"] == "message.created"
    assert event["message"]["author_avatar"] == "https://cdn.example.com/carlos1.jpg"
    assert event["message"]["author_name"] == "Carlos Silva Atualizado"
    assert event["message"]["created_at"].endswith("Z")


@pytest.mark.asyncio
async def test_create_note_idempotency_with_client_id() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=100, company_id=1, name="Operação Teste"))
        await session.commit()

    req = MockRequest(
        user={"id": "user-uuid-1", "name": "Carlos Silva", "is_superuser": True},
        company={"id": 1, "slug": "animoshop"},
    )
    note_payload = OperationNoteCreate(
        content="Mensagem com client_id idempotente",
        category="geral",
        mentions="[]",
        client_id="unique-client-token-999",
    )

    with patch("app.modules.purchase.router_operation.require_procurement_capability", return_value={"role": "admin"}):
        async with session_factory() as session:
            first_result = await create_note(100, note_payload, req, session)  # type: ignore[arg-type]
            await session.commit()
            assert first_result.client_id == "unique-client-token-999"

        async with session_factory() as session:
            # Re-sending identical client_id
            second_result = await create_note(100, note_payload, req, session)  # type: ignore[arg-type]
            assert second_result.id == first_result.id
            assert second_result.client_id == "unique-client-token-999"

            # Verify only 1 note row exists in DB
            res = await session.execute(text("SELECT count(*) FROM purchase_operation_notes WHERE operation_id = 100"))
            assert res.scalar() == 1

    await engine.dispose()


@pytest.mark.asyncio
async def test_edit_note_window_and_grace_period() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=200, company_id=1, name="Operação Edição"))
        await session.commit()

    author_req = MockRequest(
        user={"id": "author-uuid", "name": "Author", "is_superuser": True},
        company={"id": 1, "slug": "animoshop"},
    )
    other_req = MockRequest(
        user={"id": "other-uuid", "name": "Other", "is_superuser": True},
        company={"id": 1, "slug": "animoshop"},
    )

    now = utcnow()

    async with session_factory() as session:
        session.add(OperationNote(id=1, operation_id=200, author_id="author-uuid", author_name="Author", content="Msg 1", mentions="[]", created_at=now - timedelta(seconds=60)))
        session.add(OperationNote(id=2, operation_id=200, author_id="author-uuid", author_name="Author", content="Msg 2", mentions="[]", created_at=now - timedelta(seconds=125)))
        session.add(OperationNote(id=3, operation_id=200, author_id="author-uuid", author_name="Author", content="Msg 3", mentions="[]", created_at=now - timedelta(seconds=140)))
        await session.commit()

    with patch("app.modules.purchase.router_operation.require_procurement_capability", return_value={"role": "admin"}):
        async with session_factory() as session:
            res1 = await update_note(200, 1, OperationNoteCreate(content="Msg 1 editada"), author_req, session)  # type: ignore[arg-type]
            assert res1.content == "Msg 1 editada"

            res2 = await update_note(200, 2, OperationNoteCreate(content="Msg 2 editada sob tolerância"), author_req, session)  # type: ignore[arg-type]
            assert res2.content == "Msg 2 editada sob tolerância"

            with pytest.raises(HTTPException) as exc_info:
                await update_note(200, 3, OperationNoteCreate(content="Msg 3 tarde demais"), author_req, session)  # type: ignore[arg-type]
            assert exc_info.value.status_code == 400
            assert "expirou" in exc_info.value.detail

            with pytest.raises(HTTPException) as exc_author:
                await update_note(200, 1, OperationNoteCreate(content="Tentativa de outro autor"), other_req, session)  # type: ignore[arg-type]
            assert exc_author.value.status_code == 403
            assert "Apenas o autor" in exc_author.value.detail

    await engine.dispose()


@pytest.mark.asyncio
async def test_edit_notifies_only_new_mentions() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=300, company_id=1, name="Operação Menções"))
        await session.execute(
            text(
                'INSERT INTO "user" (id, name, email) VALUES '
                "('author-uuid', 'Author', 'author@animoshop.com.br'), "
                "('user-1', 'User 1', 'u1@animoshop.com.br'), "
                "('user-2', 'User 2', 'u2@animoshop.com.br')"
            )
        )
        await session.execute(
            text(
                'INSERT INTO "user_companies" (user_id, company_id) VALUES '
                "('author-uuid', 1), ('user-1', 1), ('user-2', 1)"
            )
        )
        session.add(
            OperationNote(
                id=1,
                operation_id=300,
                author_id="author-uuid",
                author_name="Author",
                content="Olá @User1",
                mentions='["user-1"]',
                created_at=utcnow(),
            )
        )
        session.add(
            Notification(
                company_id=1,
                user_id="user-1",
                title="Nova menção",
                message="Author mencionou você",
                type="info",
                entity_type="operation",
                entity_id=300,
                url="/compras/planejamento?operationId=300&tab=notas",
            )
        )
        await session.commit()

    author_req = MockRequest(
        user={"id": "author-uuid", "name": "Author", "is_superuser": True},
        company={"id": 1, "slug": "animoshop"},
    )

    with patch("app.modules.purchase.router_operation.require_procurement_capability", return_value={"role": "admin"}):
        async with session_factory() as session:
            edit_payload = OperationNoteCreate(
                content="Olá @User1 e @User2",
                mentions='["user-1", "user-2"]',
            )
            await update_note(300, 1, edit_payload, author_req, session)  # type: ignore[arg-type]
            await session.commit()

            notifs_u1 = (await session.execute(text("SELECT count(*) FROM notifications WHERE user_id = 'user-1'"))).scalar()
            notifs_u2 = (await session.execute(text("SELECT count(*) FROM notifications WHERE user_id = 'user-2'"))).scalar()

            assert notifs_u1 == 1
            assert notifs_u2 == 1

            notif_row = (await session.execute(text("SELECT url FROM notifications WHERE user_id = 'user-2'"))).mappings().first()
            assert notif_row["url"] == "/compras/planejamento?operationId=300&tab=notas"

    await engine.dispose()


@pytest.mark.asyncio
async def test_individual_notification_isolation_and_scoping() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(Notification(id=1, company_id=1, user_id="user-alice", title="Alice only", message="Hi Alice", type="info"))
        session.add(Notification(id=2, company_id=1, user_id="user-bob", title="Bob only", message="Hi Bob", type="info"))
        session.add(Notification(id=3, company_id=1, user_id=None, title="System wide", message="Hi everyone", type="info"))
        await session.commit()

    alice_req = MockRequest(
        user={"id": "user-alice", "name": "Alice"},
        company={"id": 1, "slug": "animoshop"},
    )
    bob_req = MockRequest(
        user={"id": "user-bob", "name": "Bob"},
        company={"id": 1, "slug": "animoshop"},
    )

    async with session_factory() as session:
        alice_result = await list_notifications(alice_req, session)  # type: ignore[arg-type]
        alice_ids = {n["id"] for n in alice_result["notifications"]}
        assert alice_ids == {1, 3}

        bob_result = await list_notifications(bob_req, session)  # type: ignore[arg-type]
        bob_ids = {n["id"] for n in bob_result["notifications"]}
        assert bob_ids == {2, 3}

    await engine.dispose()


@pytest.mark.asyncio
async def test_notes_cursor_pagination_and_counts() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=400, company_id=1, name="Operação Paginação"))
        for i in range(1, 6):
            cat = "logistica" if i in (2, 4) else "geral"
            session.add(
                OperationNote(
                    id=i,
                    operation_id=400,
                    author_id="user-author",
                    author_name="Author",
                    content=f"Nota {i}",
                    category=cat,
                    mentions="[]",
                    created_at=utcnow() + timedelta(seconds=i),
                )
            )
        await session.commit()

    req = MockRequest(
        user={"id": "user-author", "name": "Author", "is_superuser": True},
        company={"id": 1, "slug": "animoshop"},
    )

    async with session_factory() as session:
        counts = await get_notes_counts(400, req, session)  # type: ignore[arg-type]
        assert counts.total == 5
        assert counts.categories["geral"] == 3
        assert counts.categories["logistica"] == 2
        assert counts.categories["financeiro"] == 0

        resp = Response()
        page1 = await list_notes(400, req, resp, limit=2, before_id=None, category="all", db=session)  # type: ignore[arg-type]
        assert len(page1) == 2
        assert resp.headers.get("X-Has-More") == "true"
        oldest_id = int(resp.headers.get("X-Oldest-Id"))  # type: ignore[arg-type]
        assert oldest_id == page1[0].id

        resp2 = Response()
        page2 = await list_notes(400, req, resp2, limit=2, before_id=oldest_id, category="all", db=session)  # type: ignore[arg-type]
        assert len(page2) == 2
        assert resp2.headers.get("X-Has-More") == "true"

        resp3 = Response()
        logistica_notes = await list_notes(400, req, resp3, limit=10, before_id=None, category="logistica", db=session)  # type: ignore[arg-type]
        assert len(logistica_notes) == 2
        assert all(n.category == "logistica" for n in logistica_notes)

    await engine.dispose()


@pytest.mark.asyncio
async def test_realtime_twenty_concurrent_connections() -> None:
    hub = RealtimeHub(send_timeout_seconds=0.5)
    channel = "purchase_operation_chat:1:500"

    sockets = [FakeWebSocket() for _ in range(20)]

    for ws in sockets:
        await hub.subscribe(channel, ws)  # type: ignore[arg-type]

    assert await hub.connection_count(channel) == 20

    test_event = {
        "type": "message.created",
        "operation_id": 500,
        "message": {"id": 1, "content": "Broadcast para 20 usuários"},
    }
    await hub.broadcast(channel, test_event)

    for idx, ws in enumerate(sockets):
        assert len(ws.events) == 1, f"Socket {idx} should have received exactly 1 event"
        assert ws.events[0] == test_event

    for ws in sockets:
        await hub.unsubscribe(channel, ws)  # type: ignore[arg-type]

    assert await hub.connection_count(channel) == 0


@pytest.mark.asyncio
async def test_concurrent_idempotent_creates_with_same_client_id() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=600, company_id=1, name="Operação Concorrente"))
        await session.execute(
            text('INSERT INTO "user" (id, name, email) VALUES (\'user-c1\', \'Concurrent User\', \'c@test.com\')')
        )
        await session.execute(
            text('INSERT INTO "user_companies" (user_id, company_id) VALUES (\'user-c1\', 1)')
        )
        await session.commit()

    req = MockRequest(
        user={"id": "user-c1", "name": "Concurrent User", "is_superuser": True},
        company={"id": 1, "slug": "animoshop"},
    )
    payload = OperationNoteCreate(
        content="Mensagem concorrente idempotente",
        category="geral",
        mentions="[]",
        client_id="concurrent-token-12345",
    )

    # 1. First request creates the note
    with patch("app.modules.purchase.router_operation.require_procurement_capability", return_value={"role": "admin"}):
        async with session_factory() as session:
            note1 = await create_note(600, payload, req, session)  # type: ignore[arg-type]
            assert note1.client_id == "concurrent-token-12345"

        # 2. Simulate concurrent race condition where initial select did not see the note
        # and DB commit raises IntegrityError due to unique constraint.
        # create_note must catch IntegrityError, rollback, fetch winner, and return winner cleanly.
        async with session_factory() as session:
            async def commit_with_race_condition():
                from sqlalchemy.exc import IntegrityError
                raise IntegrityError("UNIQUE constraint failed", orig=Exception(), params=[])

            with patch.object(session, "commit", side_effect=commit_with_race_condition):
                note2 = await create_note(600, payload, req, session)  # type: ignore[arg-type]

            assert note2.id == note1.id
            assert note2.client_id == "concurrent-token-12345"

        # 3. Exactly 1 note exists in the database
        async with session_factory() as session:
            count = (await session.execute(text("SELECT count(*) FROM purchase_operation_notes WHERE operation_id = 600"))).scalar()
            assert count == 1

    await engine.dispose()


@pytest.mark.asyncio
async def test_idempotent_create_payload_conflict_raises_409() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=700, company_id=1, name="Operação Conflito"))
        await session.execute(
            text('INSERT INTO "user" (id, name, email) VALUES (\'user-cf1\', \'Conflict User\', \'cf@test.com\')')
        )
        await session.execute(
            text('INSERT INTO "user_companies" (user_id, company_id) VALUES (\'user-cf1\', 1)')
        )
        await session.commit()

    req = MockRequest(
        user={"id": "user-cf1", "name": "Conflict User", "is_superuser": True},
        company={"id": 1, "slug": "animoshop"},
    )
    original_payload = OperationNoteCreate(
        content="Mensagem original",
        category="geral",
        mentions="[]",
        client_id="conflict-token-999",
    )
    conflicting_payload = OperationNoteCreate(
        content="Mensagem divergente com mesma chave",
        category="geral",
        mentions="[]",
        client_id="conflict-token-999",
    )

    with patch("app.modules.purchase.router_operation.require_procurement_capability", return_value={"role": "admin"}):
        async with session_factory() as session:
            note1 = await create_note(700, original_payload, req, session)  # type: ignore[arg-type]
            await session.commit()
            assert note1.client_id == "conflict-token-999"

        async with session_factory() as session:
            with pytest.raises(HTTPException) as exc_info:
                await create_note(700, conflicting_payload, req, session)  # type: ignore[arg-type]
            assert exc_info.value.status_code == 409
            assert "Conflito de idempotência" in exc_info.value.detail

    await engine.dispose()


@pytest.mark.asyncio
async def test_check_user_operation_access_real_permissions() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Company 1", slug="c1", erp_server="s", erp_database="d", erp_user="u", erp_password="p", schema_name="public"))
        session.add(Company(id=2, name="Company 2", slug="c2", erp_server="s", erp_database="d", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=100, company_id=1, name="Op Real Auth"))

        cap_view = AccessCapability(key="procurement.view", resource="procurement", action="view")
        cap_manage = AccessCapability(key="procurement.notes_manage", resource="procurement", action="notes_manage")
        cap_other = AccessCapability(key="tasks.create", resource="tasks", action="create")
        session.add_all([cap_view, cap_manage, cap_other])
        await session.flush()

        role_view = AccessRole(company_id=1, name="Viewer", slug="viewer", default_scope="company")
        role_manage = AccessRole(company_id=1, name="Manager", slug="manager", default_scope="company")
        role_other = AccessRole(company_id=1, name="Other", slug="other", default_scope="company")
        session.add_all([role_view, role_manage, role_other])
        await session.flush()

        session.add(AccessRoleCapability(role_id=role_view.id, capability_id=cap_view.id))
        session.add(AccessRoleCapability(role_id=role_manage.id, capability_id=cap_manage.id))
        session.add(AccessRoleCapability(role_id=role_other.id, capability_id=cap_other.id))

        await session.execute(
            text("""
                INSERT INTO "user" (id, name, email, is_active) VALUES
                ('u_view', 'Viewer User', 'viewer@c1.com', 1),
                ('u_manage', 'Manager User', 'manager@c1.com', 1),
                ('u_none', 'No Cap User', 'none@c1.com', 1),
                ('u_foreign', 'Foreign User', 'foreign@c2.com', 1),
                ('u_inactive', 'Inactive User', 'inactive@c1.com', 0)
            """)
        )
        await session.execute(
            text("""
                INSERT INTO "user_companies" (user_id, company_id) VALUES
                ('u_view', 1),
                ('u_manage', 1),
                ('u_none', 1),
                ('u_foreign', 2),
                ('u_inactive', 1)
            """)
        )
        await session.flush()

        session.add(UserAccessRoleAssignment(company_id=1, user_id="u_view", role_id=role_view.id))
        session.add(UserAccessRoleAssignment(company_id=1, user_id="u_manage", role_id=role_manage.id))
        session.add(UserAccessRoleAssignment(company_id=1, user_id="u_none", role_id=role_other.id))
        session.add(UserAccessRoleAssignment(company_id=1, user_id="u_inactive", role_id=role_manage.id))
        await session.commit()

    async with session_factory() as session:
        # 1. User with procurement.view: allowed to read (require_manage=False), denied to write (require_manage=True)
        assert await check_user_operation_access(session, "u_view", 1, 100, require_manage=False) is True
        assert await check_user_operation_access(session, "u_view", 1, 100, require_manage=True) is False

        # 2. User with procurement.notes_manage: allowed to read and write
        assert await check_user_operation_access(session, "u_manage", 1, 100, require_manage=False) is True
        assert await check_user_operation_access(session, "u_manage", 1, 100, require_manage=True) is True

        # 3. User with no procurement capability: denied for both
        assert await check_user_operation_access(session, "u_none", 1, 100, require_manage=False) is False
        assert await check_user_operation_access(session, "u_none", 1, 100, require_manage=True) is False

        # 4. User from another company: denied (strict tenant isolation)
        assert await check_user_operation_access(session, "u_foreign", 1, 100, require_manage=False) is False

        # 5. Inactive user: denied
        assert await check_user_operation_access(session, "u_inactive", 1, 100, require_manage=False) is False

        # 6. Non-existent user or wrong operation: denied
        assert await check_user_operation_access(session, "ghost_user", 1, 100, require_manage=False) is False
        assert await check_user_operation_access(session, "u_manage", 1, 99999, require_manage=False) is False

        # 7. Resolver error returns False (not True!)
        with patch("app.modules.organization.access_service.resolve_effective_access", side_effect=RuntimeError("DB error")):
            assert await check_user_operation_access(session, "u_manage", 1, 100, require_manage=False) is False

    await engine.dispose()


@pytest.mark.asyncio
async def test_websocket_watchdog_revocation_with_ping_traffic() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Company 1", slug="c1", erp_server="s", erp_database="d", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=1000, company_id=1, name="Op WS Watchdog"))
        cap = AccessCapability(key="procurement.view", resource="procurement", action="view")
        session.add(cap)
        await session.flush()
        role = AccessRole(company_id=1, name="WS Role", slug="ws_role", default_scope="company")
        session.add(role)
        await session.flush()
        session.add(AccessRoleCapability(role_id=role.id, capability_id=cap.id))
        await session.execute(
            text('INSERT INTO "user" (id, name, email, is_active) VALUES (\'ws_user\', \'WS User\', \'ws@c1.com\', 1)')
        )
        await session.execute(
            text('INSERT INTO "user_companies" (user_id, company_id) VALUES (\'ws_user\', 1)')
        )
        assignment = UserAccessRoleAssignment(company_id=1, user_id="ws_user", role_id=role.id)
        session.add(assignment)
        await session.commit()

    ticket = create_realtime_ticket(
        channel=OPERATION_CHAT_CHANNEL,
        company_id=1,
        resource_id=1000,
        user_id="ws_user",
    )

    class TrafficWS:
        def __init__(self):
            self.closed = False
            self.close_code = None
            self.sent = []
            self.headers = {"origin": "http://localhost:3000"}
            self.pings_sent = 0

        async def accept(self):
            pass

        async def send_json(self, data):
            self.sent.append(data)

        async def close(self, code=1000):
            self.closed = True
            self.close_code = code

        async def receive_json(self):
            if self.closed:
                raise asyncio.CancelledError()
            if self.pings_sent == 0:
                self.pings_sent += 1
                return {"type": "authenticate", "ticket": ticket}
            
            # Simulate high-frequency ping traffic
            self.pings_sent += 1
            await asyncio.sleep(0.01)
            if self.closed:
                raise asyncio.CancelledError()
            return {"type": "ping"}

    ws = TrafficWS()

    # We patch REVALIDATION_INTERVAL to 0.05 seconds to simulate the 30s deadline elapsed
    # while pings are flowing continuously every 0.01s.
    # Pings must NOT reset or postpone the watchdog revocation!
    async def run_test():
        # Wait for connection to be established and authenticated
        for _ in range(50):
            if any(e.get("type") == "connection.ready" for e in ws.sent):
                break
            await asyncio.sleep(0.01)
        # Revoke access in database while socket is actively pinging
        async with session_factory() as session:
            await session.execute(text("DELETE FROM user_access_role_assignments WHERE user_id = 'ws_user'"))
            await session.commit()

    with patch("app.modules.purchase.router_operation._websocket_origin_allowed", return_value=True):
        with patch("app.modules.purchase.router_operation.async_session_factory", session_factory):
            with patch("app.modules.purchase.router_operation.ACCESS_REVALIDATION_INTERVAL_SECONDS", 0.05):
                import app.modules.purchase.router_operation as ro
                orig_ws = ro.operation_notes_websocket

                # Start background revocation trigger after connection
                revocation_task = asyncio.create_task(run_test())

                # Run websocket with watchdog
                ws_task = asyncio.create_task(orig_ws(ws, 1000))

                # Wait up to 1 second for watchdog to close socket
                for _ in range(20):
                    if ws.closed:
                        break
                    await asyncio.sleep(0.05)

                if not ws.closed:
                    ws_task.cancel()

                try:
                    await ws_task
                except (asyncio.CancelledError, Exception):
                    pass
                await revocation_task

    # Verify that the websocket was closed with 4403 by the watchdog
    assert ws.closed is True
    assert ws.close_code == 4403
    error_events = [e for e in ws.sent if e.get("type") == "connection.error"]
    assert len(error_events) >= 1
    assert error_events[-1]["message"] == "Acesso revogado."
    # Verify pong responses were sent during traffic
    pong_events = [e for e in ws.sent if e.get("type") == "pong"]
    assert len(pong_events) > 0

    # Verify that trying to reconnect after revocation is immediately rejected
    reconnect_ws = TrafficWS()
    with patch("app.modules.purchase.router_operation._websocket_origin_allowed", return_value=True):
        with patch("app.modules.purchase.router_operation.async_session_factory", session_factory):
            await orig_ws(reconnect_ws, 1000)

    assert reconnect_ws.closed is True
    assert reconnect_ws.close_code == 4403
    reconnect_errors = [e for e in reconnect_ws.sent if e.get("type") == "connection.error"]
    assert len(reconnect_errors) == 1
    assert reconnect_errors[0]["message"] == "Acesso não autorizado."

    await engine.dispose()


@pytest.mark.asyncio
async def test_list_notes_with_since_id_filtering() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=1100, company_id=1, name="Op Since ID Test"))
        for i in range(1, 11):
            session.add(
                OperationNote(
                    id=i,
                    operation_id=1100,
                    author_id="u1",
                    author_name="User 1",
                    content=f"Mensagem {i}",
                    category="geral" if i % 2 == 0 else "logistica",
                    created_at=utcnow() + timedelta(seconds=i),
                )
            )
        await session.commit()

    req = MockRequest(
        user={"id": "u1", "name": "User 1", "is_superuser": True},
        company={"id": 1, "slug": "animoshop"},
    )

    async with session_factory() as session:
        resp = Response()
        # Query since_id=6, limit=10
        notes = await list_notes(1100, req, resp, limit=10, since_id=6, category="all", db=session)
        assert len(notes) == 5
        note_ids = [n.id for n in notes]
        assert note_ids == [6, 7, 8, 9, 10]
        assert resp.headers["X-Oldest-Id"] == "6"
        assert resp.headers["X-Newest-Id"] == "10"
        assert resp.headers["X-Has-More"] == "false"

        # Query since_id=5 with limit=3 -> pagination
        resp2 = Response()
        notes2 = await list_notes(1100, req, resp2, limit=3, since_id=5, category="all", db=session)
        assert len(notes2) == 3
        assert [n.id for n in notes2] == [5, 6, 7]
        assert resp2.headers["X-Has-More"] == "true"
        assert resp2.headers["X-Oldest-Id"] == "5"
        assert resp2.headers["X-Newest-Id"] == "7"

    await engine.dispose()


@pytest.mark.asyncio
async def test_mentionable_users_strict_company_isolation_no_fallback() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Company 1", slug="c1", erp_server="s", erp_database="d", erp_user="u", erp_password="p", schema_name="public"))
        session.add(Company(id=2, name="Company 2 (Empty)", slug="c2", erp_server="s", erp_database="d", erp_user="u", erp_password="p", schema_name="public"))
        await session.execute(
            text('INSERT INTO "user" (id, name, email) VALUES (\'u1\', \'Company 1 User\', \'u1@c1.com\'), (\'u2\', \'Global Stranger\', \'u2@stranger.com\')')
        )
        await session.execute(
            text('INSERT INTO "user_companies" (user_id, company_id) VALUES (\'u1\', 1)')
        )
        await session.commit()

    req_c1 = MockRequest(user={"id": "u1"}, company={"id": 1, "slug": "c1"})
    req_c2 = MockRequest(user={"id": "u1"}, company={"id": 2, "slug": "c2"})

    async with session_factory() as session:
        users_c1 = await list_mentionable_users(req_c1, session)  # type: ignore[arg-type]
        assert len(users_c1) == 1
        assert users_c1[0]["id"] == "u1"

        users_c2 = await list_mentionable_users(req_c2, session)  # type: ignore[arg-type]
        assert users_c2 == []

    await engine.dispose()


@pytest.mark.asyncio
async def test_create_and_update_note_rejects_external_mentions() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Company 1", slug="c1", erp_server="s", erp_database="d", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=800, company_id=1, name="Op Mentions Isolation"))
        await session.execute(
            text('INSERT INTO "user" (id, name, email) VALUES (\'internal-user\', \'Internal User\', \'in@c1.com\'), (\'external-user\', \'External User\', \'ex@c2.com\')')
        )
        await session.execute(
            text('INSERT INTO "user_companies" (user_id, company_id) VALUES (\'internal-user\', 1)')
        )
        await session.commit()

    req = MockRequest(
        user={"id": "internal-user", "name": "Internal User", "is_superuser": True},
        company={"id": 1, "slug": "c1"},
    )
    payload = OperationNoteCreate(
        content="Tentando mencionar invasor @External",
        category="geral",
        mentions='["external-user"]',
    )

    with patch("app.modules.purchase.router_operation.require_procurement_capability", return_value={"role": "admin"}):
        async with session_factory() as session:
            note = await create_note(800, payload, req, session)  # type: ignore[arg-type]
            await session.commit()
            assert note.mentions == "[]"

            notif_count = (await session.execute(text("SELECT count(*) FROM notifications WHERE user_id = 'external-user'"))).scalar()
            assert notif_count == 0

    await engine.dispose()


@pytest.mark.asyncio
async def test_legacy_prefixed_notes_filtering_and_counts() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=900, company_id=1, name="Op Legacy Notes"))
        session.add(OperationNote(id=1, operation_id=900, author_id="u1", author_name="U1", content="Mensagem comum", category="geral", created_at=utcnow()))
        session.add(OperationNote(id=2, operation_id=900, author_id="u1", author_name="U1", content="[LOGÍSTICA] Carga embarcada", category="geral", created_at=utcnow() + timedelta(seconds=1)))
        session.add(OperationNote(id=3, operation_id=900, author_id="u1", author_name="U1", content="BL emitido", category="logistica", created_at=utcnow() + timedelta(seconds=2)))
        await session.commit()

    req = MockRequest(
        user={"id": "u1", "name": "U1", "is_superuser": True},
        company={"id": 1, "slug": "animoshop"},
    )

    async with session_factory() as session:
        counts = await get_notes_counts(900, req, session)  # type: ignore[arg-type]
        assert counts.total == 3
        assert counts.categories["logistica"] == 2
        assert counts.categories["geral"] == 1

        resp = Response()
        logistica_notes = await list_notes(900, req, resp, limit=10, before_id=None, category="logistica", db=session)  # type: ignore[arg-type]
        assert len(logistica_notes) == 2
        note_ids = {n.id for n in logistica_notes}
        assert note_ids == {2, 3}

    await engine.dispose()


@pytest.mark.asyncio
async def test_realtime_two_clients_message_and_presence_broadcast() -> None:
    engine, session_factory = await _setup_sqlite_engine()

    async with session_factory() as session:
        session.add(Company(id=1, name="Animoshop", slug="animoshop", erp_server="srv", erp_database="db", erp_user="u", erp_password="p", schema_name="public"))
        session.add(ImportOperation(id=1100, company_id=1, name="Op Multi Client"))
        await session.execute(
            text("INSERT INTO \"user\" (id, name, email, is_active) VALUES ('client_a', 'Client A', 'a@test.com', 1), ('client_b', 'Client B', 'b@test.com', 1)")
        )
        await session.execute(
            text("INSERT INTO \"user_companies\" (user_id, company_id) VALUES ('client_a', 1), ('client_b', 1)")
        )
        cap = AccessCapability(key="procurement.view", resource="procurement", action="view")
        session.add(cap)
        await session.flush()
        role = AccessRole(company_id=1, name="Role Compras", slug="role_compras", default_scope="company")
        session.add(role)
        await session.flush()
        session.add(AccessRoleCapability(role_id=role.id, capability_id=cap.id))
        session.add(UserAccessRoleAssignment(company_id=1, user_id="client_a", role_id=role.id))
        session.add(UserAccessRoleAssignment(company_id=1, user_id="client_b", role_id=role.id))
        await session.commit()

    ticket_a = create_realtime_ticket(
        channel=OPERATION_CHAT_CHANNEL,
        company_id=1,
        resource_id=1100,
        user_id="client_a",
    )
    ticket_b = create_realtime_ticket(
        channel=OPERATION_CHAT_CHANNEL,
        company_id=1,
        resource_id=1100,
        user_id="client_b",
    )

    class ClientWS:
        def __init__(self, ticket: str):
            self.ticket = ticket
            self.headers = {"origin": "http://localhost:3000"}
            self.sent: list[dict[str, Any]] = []
            self.closed = False
            self.close_code = None
            self.incoming_queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
            self.incoming_queue.put_nowait({"type": "authenticate", "ticket": self.ticket})

        async def accept(self):
            pass

        async def send_json(self, data: dict[str, Any]):
            self.sent.append(data)

        async def close(self, code: int = 1000):
            self.closed = True
            self.close_code = code

        async def receive_json(self):
            if self.closed:
                raise asyncio.CancelledError()
            try:
                return await self.incoming_queue.get()
            except asyncio.CancelledError:
                raise

    ws_a = ClientWS(ticket_a)
    ws_b = ClientWS(ticket_b)

    with patch("app.modules.purchase.router_operation._websocket_origin_allowed", return_value=True):
        with patch("app.modules.purchase.router_operation.async_session_factory", session_factory):
            with patch("app.modules.purchase.router_operation.require_procurement_capability", return_value={"role": "admin"}):
                # 1. Connect Client A
                task_a = asyncio.create_task(operation_notes_websocket(ws_a, 1100))  # type: ignore[arg-type]
                await asyncio.sleep(0.05)
                assert any(e.get("type") == "connection.ready" and e.get("online_count") == 1 for e in ws_a.sent)

                # 2. Connect Client B
                task_b = asyncio.create_task(operation_notes_websocket(ws_b, 1100))  # type: ignore[arg-type]
                await asyncio.sleep(0.05)
                assert any(e.get("type") == "connection.ready" and e.get("online_count") == 2 for e in ws_b.sent)
                assert any(e.get("type") == "presence.updated" and e.get("online_count") == 2 for e in ws_a.sent)

                # 3. Client A sends a note via create_note API
                req_a = MockRequest(
                    user={"id": "client_a", "name": "Client A", "is_superuser": True},
                    company={"id": 1, "slug": "animoshop"},
                )
                payload = OperationNoteCreate(
                    content="Mensagem de teste em tempo real de A para B",
                    category="geral",
                    mentions="[]",
                    client_id="chat-live-token-1",
                )
                async with session_factory() as session:
                    await create_note(1100, payload, req_a, session)  # type: ignore[arg-type]
                    await session.commit()

                await asyncio.sleep(0.05)

                # 4. Verify Client B received message.created in real-time
                b_created_events = [e for e in ws_b.sent if e.get("type") == "message.created"]
                assert len(b_created_events) == 1
                assert b_created_events[0]["message"]["content"] == "Mensagem de teste em tempo real de A para B"
                assert b_created_events[0]["message"]["author_name"] == "Client A"

                # 5. Client A also receives the message.created event
                a_created_events = [e for e in ws_a.sent if e.get("type") == "message.created"]
                assert len(a_created_events) == 1

                # 6. Client A disconnects
                ws_a.closed = True
                task_a.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task_a

                await asyncio.sleep(0.05)

                # 7. Client B receives presence.updated with online_count = 1
                b_presence_events = [e for e in ws_b.sent if e.get("type") == "presence.updated"]
                assert any(e.get("online_count") == 1 for e in b_presence_events)

                # Teardown Client B
                ws_b.closed = True
                task_b.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task_b

    await engine.dispose()


@pytest.mark.asyncio
async def test_migration_resolves_duplicate_client_ids_without_data_loss() -> None:
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )

    async with engine.begin() as conn:
        await conn.execute(
            text(
                """
                CREATE TABLE purchase_operation_notes (
                    id INTEGER PRIMARY KEY,
                    operation_id INTEGER NOT NULL,
                    author_id TEXT NOT NULL,
                    author_name TEXT NOT NULL,
                    content TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT 'geral',
                    mentions TEXT NOT NULL DEFAULT '[]',
                    created_at TIMESTAMP NOT NULL,
                    client_id TEXT
                )
                """
            )
        )
        # Insert duplicate rows as they existed before the unique constraint migration
        await conn.execute(
            text(
                "INSERT INTO purchase_operation_notes (id, operation_id, author_id, author_name, content, category, mentions, created_at, client_id) "
                "VALUES (101, 1200, 'u_mig', 'Mig User', 'Nota 1', 'geral', '[]', '2026-09-01 10:00:00', 'dup-token')"
            )
        )
        await conn.execute(
            text(
                "INSERT INTO purchase_operation_notes (id, operation_id, author_id, author_name, content, category, mentions, created_at, client_id) "
                "VALUES (102, 1200, 'u_mig', 'Mig User', 'Nota 2 duplicada', 'geral', '[]', '2026-09-01 10:01:00', 'dup-token')"
            )
        )
        await conn.execute(
            text(
                "INSERT INTO purchase_operation_notes (id, operation_id, author_id, author_name, content, category, mentions, created_at, client_id) "
                "VALUES (103, 1200, 'u_mig', 'Mig User', 'Nota 3 única', 'geral', '[]', '2026-09-01 10:02:00', 'unique-token')"
            )
        )

        # Execute migration de-duplication SQL (from 20260906200000_add_unique_operation_note_client_id.py)
        await conn.execute(
            text(
                """
                UPDATE purchase_operation_notes
                SET client_id = client_id || '-dup-' || id
                WHERE id IN (
                    SELECT id FROM (
                        SELECT id, ROW_NUMBER() OVER (
                            PARTITION BY operation_id, author_id, client_id
                            ORDER BY id
                        ) as rn
                        FROM purchase_operation_notes
                        WHERE client_id IS NOT NULL
                    ) t
                    WHERE t.rn > 1
                )
                """
            )
        )

        # 1. Row 101 maintains original token
        res101 = (await conn.execute(text("SELECT client_id FROM purchase_operation_notes WHERE id = 101"))).scalar()
        assert res101 == "dup-token"

        # 2. Row 102 received suffix '-dup-102'
        res102 = (await conn.execute(text("SELECT client_id FROM purchase_operation_notes WHERE id = 102"))).scalar()
        assert res102 == "dup-token-dup-102"

        # 3. Row 103 was untouched
        res103 = (await conn.execute(text("SELECT client_id FROM purchase_operation_notes WHERE id = 103"))).scalar()
        assert res103 == "unique-token"

        # 4. Total count is 3 (no message was deleted)
        total = (await conn.execute(text("SELECT count(*) FROM purchase_operation_notes WHERE operation_id = 1200"))).scalar()
        assert total == 3

        # 5. Unique constraint/index creation succeeds now without collision
        await conn.execute(
            text(
                "CREATE UNIQUE INDEX uq_purchase_operation_notes_op_author_client "
                "ON purchase_operation_notes(operation_id, author_id, client_id)"
            )
        )

    await engine.dispose()
