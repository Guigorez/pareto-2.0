"""Append-only audit event persistence.

This table is deliberately independent from the entity being audited.  An
event must remain available after a task, member, or other business record is
deleted, so ``entity_id`` is a value rather than a foreign key.
"""

from datetime import datetime
from typing import ClassVar, Optional

from sqlalchemy import Column, Index, Text
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class AuditEvent(SQLModel, table=True):
    """A durable record of an action performed in a company scope."""

    __tablename__: ClassVar[str] = "audit_events"
    __table_args__ = (
        Index("ix_audit_events_company_occurred", "company_id", "occurred_at"),
        Index("ix_audit_events_actor_occurred", "actor_id", "occurred_at"),
        Index("ix_audit_events_entity", "entity_type", "entity_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    occurred_at: datetime = Field(default_factory=utcnow, index=True)
    company_id: int = Field(foreign_key="companies.id", index=True)

    actor_type: str = Field(default="system", max_length=24, index=True)
    actor_id: Optional[str] = Field(default=None, max_length=128, index=True)
    actor_name_snapshot: Optional[str] = Field(default=None, max_length=160)

    action: str = Field(max_length=100, index=True)
    entity_type: str = Field(max_length=64, index=True)
    entity_id: Optional[str] = Field(default=None, max_length=128, index=True)
    entity_label_snapshot: Optional[str] = Field(default=None, max_length=255)

    outcome: str = Field(default="success", max_length=16, index=True)
    reason: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    changes_json: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    metadata_json: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))

    source_client: str = Field(default="web", max_length=32, index=True)
    request_id: Optional[str] = Field(default=None, max_length=128, index=True)
    deployment_sha: Optional[str] = Field(default=None, max_length=64)
    agent_run_id: Optional[str] = Field(default=None, max_length=128, index=True)
    created_at: datetime = Field(default_factory=utcnow, index=True)
