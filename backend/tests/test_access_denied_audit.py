"""Regression test for durable authorization-denial events."""

from __future__ import annotations

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool
from starlette.requests import Request
from starlette.responses import Response
from sqlmodel import select

from app.core.company import Company
from app.core import database
from app.core.request_context import RequestContextMiddleware
from app.modules.audit.models import AuditEvent


@pytest.mark.asyncio
async def test_forbidden_response_is_recorded_with_normalized_route(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as connection:
        await connection.run_sync(Company.__table__.create)
        await connection.run_sync(AuditEvent.__table__.create)

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    monkeypatch.setattr(database, "async_session_factory", sessions)
    async with sessions() as session:
        session.add(
            Company(
                id=1,
                slug="denied-audit-company",
                name="Denied Audit Company",
                erp_server="unused",
                erp_database="unused",
                erp_user="unused",
                erp_password="unused",
                schema_name="public",
            )
        )
        await session.commit()

    request = Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/tasks/123",
            "raw_path": b"/api/v1/tasks/123",
            "query_string": b"",
            "headers": [],
            "scheme": "http",
            "server": ("testserver", 80),
            "client": ("testclient", 1234),
            "root_path": "",
        }
    )
    request.state.company = {"id": 1}
    request.state.user = {"id": "user-1", "name": "Usuário negado"}

    async def call_next(_: Request) -> Response:
        return Response(status_code=403)

    middleware = RequestContextMiddleware(lambda *_: None)
    response = await middleware.dispatch(request, call_next)

    assert response.status_code == 403
    async with sessions() as session:
        event = (
            await session.execute(
                select(AuditEvent).where(AuditEvent.action == "security.access_denied")
            )
        ).scalar_one()
        assert event.company_id == 1
        assert event.actor_id == "user-1"
        assert event.outcome == "denied"
        assert event.entity_id == "/api/v1/tasks/{id}"
        assert event.request_id

    await engine.dispose()
