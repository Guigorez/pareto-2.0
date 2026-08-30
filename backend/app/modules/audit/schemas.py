"""Public schemas for the administrative audit API."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class AuditEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    occurred_at: datetime
    company_id: int
    actor_type: str
    actor_id: str | None = None
    actor_name_snapshot: str | None = None
    action: str
    entity_type: str
    entity_id: str | None = None
    entity_label_snapshot: str | None = None
    outcome: str
    reason: str | None = None
    changes: dict[str, Any] | None = None
    metadata: dict[str, Any] | None = None
    source_client: str
    request_id: str | None = None
    deployment_sha: str | None = None
    agent_run_id: str | None = None
    created_at: datetime


class AuditEventPage(BaseModel):
    items: list[AuditEventResponse]
    next_cursor: int | None = None
