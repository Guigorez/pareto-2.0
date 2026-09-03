"""Regression tests for administrative company audit events."""

from __future__ import annotations

import json
from types import SimpleNamespace

import pytest
from sqlmodel import select

from app.core.company import UserCompany
from app.modules.admin import router_companies
from app.modules.audit.models import AuditEvent
from app.modules.admin.router_companies import assign_user_to_company, create_new_company
from tests.audit_test_helpers import _session


ACTOR = {"id": "actor-1", "name": "Administrador de teste", "is_superuser": True}


@pytest.mark.asyncio
async def test_company_creation_records_safe_audit_event(monkeypatch: pytest.MonkeyPatch) -> None:
    engine, session = await _session()
    try:
        async def fake_create_company_schema(_: str) -> None:
            return None

        monkeypatch.setattr(router_companies, "create_company_schema", fake_create_company_schema)
        request = SimpleNamespace(state=SimpleNamespace(company={"id": 1}, user=ACTOR))
        company = await create_new_company(
            request,
            {
                "slug": "nova-empresa",
                "name": "Nova Empresa",
                "trading_name": "Nova",
                "erp_server": "erp.internal",
                "erp_database": "pareto",
                "erp_user": "erp-reader",
                "erp_password": "senha-que-nao-deve-ir-para-auditoria",
            },
            session,
            ACTOR,
        )
        event = (
            await session.execute(
                select(AuditEvent).where(AuditEvent.action == "organization.company_created")
            )
        ).scalar_one()
        payload = json.loads(event.changes_json or "{}")
        assert event.company_id == company.id
        assert event.actor_id == "actor-1"
        assert payload["erp_credentials_present"] is True
        assert "senha-que-nao-deve-ir-para-auditoria" not in (event.changes_json or "")
    finally:
        await session.close()
        await engine.dispose()


@pytest.mark.asyncio
async def test_company_access_grant_records_audit_event() -> None:
    engine, session = await _session(UserCompany.__table__)
    try:
        request = SimpleNamespace(state=SimpleNamespace(company={"id": 1}, user=ACTOR))
        await assign_user_to_company(1, request, "target-user", "Admin", session, ACTOR)
        event = (
            await session.execute(
                select(AuditEvent).where(AuditEvent.action == "organization.access_granted")
            )
        ).scalar_one()
        assert event.company_id == 1
        assert event.entity_id == "target-user:1"
        assert "target-user" in (event.changes_json or "")
    finally:
        await session.close()
        await engine.dispose()
