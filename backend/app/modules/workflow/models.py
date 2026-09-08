"""SQLModel ORM models for operational workflow, persistent events, and cases (L1-05).
=============================================================================

Implements:
1. Outbox table (`operational_events`) for atomic domain event persistence.
2. Deduplicated cases table (`operational_cases`) grouping affected entities under a common cause.
3. Decision invalidation table (`decision_invalidations`) documenting superseded recommendations.
"""

from datetime import datetime
from typing import Any, ClassVar, Optional

from sqlalchemy import Column, JSON, Text
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class OperationalEvent(SQLModel, table=True):
    """Transactional Outbox event record.
    
    Guarantees reliable message delivery even when background workers fail,
    restart, or run out-of-order.
    """

    __tablename__: ClassVar[str] = "operational_events"

    id: Optional[int] = Field(default=None, primary_key=True)
    event_id: str = Field(index=True, unique=True, max_length=64)
    company_id: int = Field(foreign_key="companies.id", index=True)
    event_type: str = Field(index=True, max_length=64)  # e.g., "import_eta_changed"
    aggregate_type: str = Field(index=True, max_length=64)  # e.g., "import_operation"
    aggregate_id: str = Field(index=True, max_length=64)
    aggregate_version: int = Field(default=1)
    idempotency_key: str = Field(index=True, unique=True, max_length=128)
    payload: dict[str, Any] = Field(sa_column=Column(JSON), default_factory=dict)
    processing_state: str = Field(default="PENDING", index=True, max_length=32)
    retry_count: int = Field(default=0)
    locked_until: Optional[datetime] = Field(default=None, index=True)
    last_error: Optional[str] = Field(default=None, sa_column=Column(Text))
    occurred_at: datetime = Field(default_factory=utcnow)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class OperationalCase(SQLModel, table=True):
    """A durable operational incident aggregating one root cause and multiple affected entities."""

    __tablename__: ClassVar[str] = "operational_cases"

    id: Optional[int] = Field(default=None, primary_key=True)
    case_id: str = Field(index=True, unique=True, max_length=128)  # URN, e.g. "case:1:import_delay:op_104"
    company_id: int = Field(foreign_key="companies.id", index=True)
    deduplication_hash: str = Field(index=True, max_length=64)  # Deterministic SHA-256
    cause_identifier: str = Field(index=True, max_length=128)  # e.g. "operation_id:104:delay"
    category: str = Field(index=True, max_length=64)  # IMPORT_DELAY, STOCKOUT_RISK, etc.
    title: str = Field(max_length=255)
    description: str = Field(default="", sa_column=Column(Text))
    severity: str = Field(default="MEDIUM", max_length=32)  # LOW, MEDIUM, HIGH, CRITICAL
    status: str = Field(default="OPEN", index=True, max_length=32)  # OPEN, IN_ANALYSIS, ACTION_PROPOSED, WAITING_EVIDENCE, RESOLVED, DISMISSED
    affected_entities: list[dict[str, Any]] = Field(sa_column=Column(JSON), default_factory=list)
    
    # Assignee: if unconfigured, stays None; NEVER fabricate a user.
    assignee_user_id: Optional[str] = Field(default=None, index=True, max_length=64)
    assignee_user_name: Optional[str] = Field(default=None, max_length=120)
    
    # Linked Kanban Task in existing `tasks` table
    task_id: Optional[int] = Field(default=None, foreign_key="tasks.id", index=True)
    
    last_processed_version: int = Field(default=1)
    
    # Resolution evidence audit
    resolution_evidence: Optional[str] = Field(default=None, sa_column=Column(Text))
    resolved_at: Optional[datetime] = Field(default=None, index=True)
    resolved_by: Optional[str] = Field(default=None, max_length=64)
    
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class DecisionInvalidation(SQLModel, table=True):
    """Audit record when upstream facts (e.g. import ETA delay) invalidate prior decisions."""

    __tablename__: ClassVar[str] = "decision_invalidations"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    decision_type: str = Field(index=True, max_length=64)  # e.g. "forecasting_recommendation", "ads_budget"
    decision_id: Optional[str] = Field(default=None, index=True, max_length=128)
    sku: Optional[str] = Field(default=None, index=True, max_length=100)
    cause_case_id: str = Field(index=True, max_length=128)
    invalidation_reason: str = Field(sa_column=Column(Text))
    invalidated_at: datetime = Field(default_factory=utcnow, index=True)
    created_at: datetime = Field(default_factory=utcnow)