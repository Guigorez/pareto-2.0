"""Regression tests for audit events emitted by legacy access routes."""

from __future__ import annotations

from types import SimpleNamespace

import pytest
from sqlalchemy import text
from sqlmodel import select

from app.modules.audit.models import AuditEvent
from app.modules.auth.models import Role, RolePermission, Team, TeamCompany
from app.modules.auth.router_members import MemberCreate, create_member
from app.modules.auth.router_roles import RoleCreate, create_role
from app.modules.auth.router_teams import TeamCreate, create_team
from app.modules.refunds.models import Refund
from app.modules.refunds.router import create_refund
from app.modules.refunds.schemas import RefundCreate
from app.modules.rma.models import RmaTicket
from app.modules.rma.router import create_ticket
from app.modules.rma.schemas import RmaTicketCreate
from tests.audit_test_helpers import _session, _sync_session


ACTOR = {"id": "actor-1", "name": "Auditor de teste", "is_superuser": True}


def _request() -> SimpleNamespace:
    return SimpleNamespace(state=SimpleNamespace(company={"id": 1}))


@pytest.mark.asyncio
async def test_legacy_member_creation_records_audit_event() -> None:
    engine, session = await _session(include_user=True)
    try:
        await session.execute(
            text(
                '''
                INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
                VALUES ('actor-1', 'Auditor de teste', 'actor@animoshop.com.br', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                '''
            )
        )
        await create_member(
            MemberCreate(email="new@animoshop.com.br", full_name="Nova pessoa"),
            _request(),
            session,
            ACTOR,
        )
        event = (
            await session.execute(
                select(AuditEvent).where(AuditEvent.action == "member.created")
            )
        ).scalar_one()
        assert event.company_id == 1
        assert event.actor_id == "actor-1"
        assert event.entity_type == "member"
    finally:
        await session.close()
        await engine.dispose()


@pytest.mark.asyncio
async def test_legacy_role_creation_records_audit_event() -> None:
    engine, session = await _session(Role.__table__, RolePermission.__table__)
    try:
        await create_role(
            RoleCreate(
                name="Operação",
                description="Permissões operacionais",
                permissions=[{"resource": "Geral / Tarefas", "can_view": True}],
            ),
            _request(),
            session,
            ACTOR,
        )
        event = (
            await session.execute(
                select(AuditEvent).where(AuditEvent.action == "role.created")
            )
        ).scalar_one()
        assert event.company_id == 1
        assert event.entity_type == "role"
        assert event.actor_name_snapshot == "Auditor de teste"
    finally:
        await session.close()
        await engine.dispose()


@pytest.mark.asyncio
async def test_legacy_team_creation_records_audit_event() -> None:
    engine, session = await _session(Team.__table__, TeamCompany.__table__)
    try:
        await create_team(
            TeamCreate(name="Operações", description="Equipe operacional"),
            _request(),
            session,
            ACTOR,
        )
        event = (
            await session.execute(
                select(AuditEvent).where(AuditEvent.action == "team.created")
            )
        ).scalar_one()
        assert event.company_id == 1
        assert event.entity_type == "team"
    finally:
        await session.close()
        await engine.dispose()


@pytest.mark.asyncio
async def test_refund_creation_records_audit_event_without_customer_text() -> None:
    engine, session = await _session(Refund.__table__)
    try:
        request = SimpleNamespace(
            state=SimpleNamespace(company={"id": 1}, user=ACTOR)
        )
        await create_refund(
            RefundCreate(
                customer_name="Cliente reservado",
                product_name="Produto",
                sku="SKU-1",
                amount=99.5,
                reason="Defeito",
                details="Texto que não deve ir para a auditoria",
            ),
            request,
            session,
            ACTOR,
        )
        event = (
            await session.execute(
                select(AuditEvent).where(AuditEvent.action == "refund.created")
            )
        ).scalar_one()
        assert event.company_id == 1
        assert "Cliente reservado" not in (event.changes_json or "")
        assert "Texto que não deve ir para a auditoria" not in (event.changes_json or "")
    finally:
        await session.close()
        await engine.dispose()


def test_rma_creation_records_audit_event_without_free_form_text() -> None:
    engine, session = _sync_session(RmaTicket.__table__)
    try:
        request = SimpleNamespace(
            state=SimpleNamespace(company={"id": 1}, user=ACTOR)
        )
        create_ticket(
            RmaTicketCreate(
                product_sku="SKU-RMA-1",
                product_name="Produto com defeito",
                customer_info="Cliente reservado",
                notes="Nota interna que não deve ir para a auditoria",
            ),
            request,
            session,
        )
        event = session.exec(
            select(AuditEvent).where(AuditEvent.action == "rma.ticket_created")
        ).one()
        assert event.company_id == 1
        assert "Cliente reservado" not in (event.changes_json or "")
        assert "Nota interna que não deve ir para a auditoria" not in (event.changes_json or "")
    finally:
        session.close()
        engine.dispose()
