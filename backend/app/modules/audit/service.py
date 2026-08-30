"""Application service for recording audit events."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Mapping

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session

from app.core.request_context import get_request_context
from app.core.time import utcnow
from app.modules.audit.models import AuditEvent
from app.modules.audit.sanitizer import dumps_sanitized, sanitize_value

ACTOR_TYPES = frozenset({"user", "agent", "system", "cron", "integration"})
OUTCOMES = frozenset({"success", "denied", "failed"})


def audit_request_context(request: Any) -> dict[str, str | None]:
    """Build audit actor/correlation fields from trusted request state."""

    user = getattr(request.state, "user", {})
    return {
        "actor_type": "user",
        "actor_id": str(user.get("id")) if user.get("id") is not None else None,
        "actor_name_snapshot": user.get("name"),
        "request_id": getattr(request.state, "request_id", None),
        "deployment_sha": getattr(request.state, "deployment_sha", None),
    }


def record_audit_event(
    db: AsyncSession | Session,
    *,
    company_id: int,
    action: str,
    entity_type: str,
    actor_type: str = "system",
    actor_id: str | None = None,
    actor_name_snapshot: str | None = None,
    entity_id: str | int | None = None,
    entity_label_snapshot: str | None = None,
    outcome: str = "success",
    reason: str | None = None,
    changes: Mapping[str, Any] | None = None,
    metadata: Mapping[str, Any] | None = None,
    source_client: str = "web",
    request_id: str | None = None,
    deployment_sha: str | None = None,
    agent_run_id: str | None = None,
    occurred_at: datetime | None = None,
) -> AuditEvent:
    """Add an event to the current transaction without committing it.

    The business operation and its audit event should be committed by the same
    request transaction.  If the business operation rolls back, this event
    rolls back with it.
    """

    if actor_type not in ACTOR_TYPES:
        raise ValueError(f"Unsupported audit actor type: {actor_type}")
    if outcome not in OUTCOMES:
        raise ValueError(f"Unsupported audit outcome: {outcome}")
    if not action or len(action) > 100:
        raise ValueError("Audit action must contain between 1 and 100 characters")
    if not entity_type or len(entity_type) > 64:
        raise ValueError("Audit entity_type must contain between 1 and 64 characters")

    request_context = get_request_context()
    request_id = request_id or request_context.get("request_id")
    deployment_sha = deployment_sha or request_context.get("deployment_sha")

    event = AuditEvent(
        occurred_at=occurred_at or utcnow(),
        company_id=company_id,
        actor_type=actor_type,
        actor_id=str(actor_id) if actor_id is not None else None,
        actor_name_snapshot=sanitize_value(actor_name_snapshot),
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        entity_label_snapshot=sanitize_value(entity_label_snapshot),
        outcome=outcome,
        reason=sanitize_value(reason),
        changes_json=dumps_sanitized(changes) if changes is not None else None,
        metadata_json=dumps_sanitized(metadata) if metadata is not None else None,
        source_client=source_client[:32],
        request_id=request_id[:128] if request_id else None,
        deployment_sha=deployment_sha[:64] if deployment_sha else None,
        agent_run_id=agent_run_id[:128] if agent_run_id else None,
    )
    db.add(event)
    return event


def record_audit_event_sync(
    db: Session,
    **kwargs: Any,
) -> AuditEvent:
    """Add an audit event to a legacy synchronous request transaction.

    The event is deliberately not committed here.  The route/dependency owns
    the transaction, just like the async helper above.
    """

    return record_audit_event(db, **kwargs)
