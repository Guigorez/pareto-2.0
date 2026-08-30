"""Read-only administrative API for the audit trail."""

from __future__ import annotations

import json
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import Select, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db, RequirePermission
from app.core.permissions import PermissionsRegistry
from app.modules.audit.models import AuditEvent
from app.modules.audit.sanitizer import sanitize_value
from app.modules.audit.schemas import AuditEventPage, AuditEventResponse

router = APIRouter()


def _decode_json(value: str | None) -> dict[str, Any] | None:
    if not value:
        return None
    try:
        decoded = json.loads(value)
    except (TypeError, json.JSONDecodeError):
        return None
    sanitized = sanitize_value(decoded)
    if isinstance(sanitized, dict):
        return sanitized
    return {"value": sanitized}


def _response(event: AuditEvent) -> AuditEventResponse:
    return AuditEventResponse(
        id=event.id,
        occurred_at=event.occurred_at,
        company_id=event.company_id,
        actor_type=event.actor_type,
        actor_id=event.actor_id,
        actor_name_snapshot=sanitize_value(event.actor_name_snapshot),
        action=event.action,
        entity_type=event.entity_type,
        entity_id=event.entity_id,
        entity_label_snapshot=sanitize_value(event.entity_label_snapshot),
        outcome=event.outcome,
        reason=sanitize_value(event.reason),
        changes=_decode_json(event.changes_json),
        metadata=_decode_json(event.metadata_json),
        source_client=event.source_client,
        request_id=event.request_id,
        deployment_sha=event.deployment_sha,
        agent_run_id=event.agent_run_id,
        created_at=event.created_at,
    )


def _company_id(request: Request) -> int:
    company = getattr(request.state, "company", None)
    if not company or not company.get("id"):
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    return int(company["id"])


async def _list_events(
    request: Request,
    db: AsyncSession,
    *,
    limit: int,
    before_id: int | None,
    actor_id: str | None,
    actor_type: str | None,
    action: str | None,
    entity_type: str | None,
    entity_id: str | None,
    outcome: str | None,
    request_id: str | None,
    date_from: datetime | None,
    date_to: datetime | None,
) -> AuditEventPage:
    statement: Select[tuple[AuditEvent]] = select(AuditEvent).where(
        AuditEvent.company_id == _company_id(request)
    )
    if before_id is not None:
        statement = statement.where(AuditEvent.id < before_id)
    if actor_id:
        statement = statement.where(AuditEvent.actor_id == actor_id)
    if actor_type:
        statement = statement.where(AuditEvent.actor_type == actor_type)
    if action:
        statement = statement.where(AuditEvent.action == action)
    if entity_type:
        statement = statement.where(AuditEvent.entity_type == entity_type)
    if entity_id:
        statement = statement.where(AuditEvent.entity_id == entity_id)
    if outcome:
        statement = statement.where(AuditEvent.outcome == outcome)
    if request_id:
        statement = statement.where(AuditEvent.request_id == request_id)
    if date_from:
        statement = statement.where(AuditEvent.occurred_at >= date_from)
    if date_to:
        statement = statement.where(AuditEvent.occurred_at <= date_to)

    statement = statement.order_by(
        AuditEvent.occurred_at.desc(),
        AuditEvent.id.desc(),
    ).limit(limit + 1)
    events = list((await db.execute(statement)).scalars().all())
    next_cursor = events[limit].id if len(events) > limit else None
    return AuditEventPage(
        items=[_response(event) for event in events[:limit]],
        next_cursor=next_cursor,
    )


@router.get(
    "/events",
    response_model=AuditEventPage,
    dependencies=[Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_AUDIT, "can_view"))],
)
async def list_audit_events(
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
    limit: int = Query(50, ge=1, le=100),
    before_id: int | None = Query(None, ge=1),
    actor_id: str | None = Query(None, max_length=128),
    actor_type: str | None = Query(None, max_length=24),
    action: str | None = Query(None, max_length=100),
    entity_type: str | None = Query(None, max_length=64),
    entity_id: str | None = Query(None, max_length=128),
    outcome: str | None = Query(None, max_length=16),
    request_id: str | None = Query(None, max_length=128),
    date_from: datetime | None = Query(None),
    date_to: datetime | None = Query(None),
) -> AuditEventPage:
    return await _list_events(
        request,
        db,
        limit=limit,
        before_id=before_id,
        actor_id=actor_id,
        actor_type=actor_type,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        outcome=outcome,
        request_id=request_id,
        date_from=date_from,
        date_to=date_to,
    )


@router.get(
    "/events/{event_id}",
    response_model=AuditEventResponse,
    dependencies=[Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_AUDIT, "can_view"))],
)
async def get_audit_event(
    event_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
) -> AuditEventResponse:
    event = (
        await db.execute(
            select(AuditEvent).where(
                AuditEvent.id == event_id,
                AuditEvent.company_id == _company_id(request),
            )
        )
    ).scalar_one_or_none()
    if event is None:
        raise HTTPException(status_code=404, detail="Evento de auditoria não encontrado.")
    return _response(event)


@router.get(
    "/requests/{request_id}",
    response_model=AuditEventPage,
    dependencies=[Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_AUDIT, "can_view"))],
)
async def list_request_audit_events(
    request_id: str,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
    limit: int = Query(100, ge=1, le=100),
    before_id: int | None = Query(None, ge=1),
) -> AuditEventPage:
    return await _list_events(
        request,
        db,
        limit=limit,
        before_id=before_id,
        actor_id=None,
        actor_type=None,
        action=None,
        entity_type=None,
        entity_id=None,
        outcome=None,
        request_id=request_id,
        date_from=None,
        date_to=None,
    )
