"""Durable workflow records for task review and approval decisions."""

from datetime import datetime
from typing import ClassVar, Optional

from sqlalchemy import Column, ForeignKey, Index, Integer, Text
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class ApprovalRequest(SQLModel, table=True):
    """Immutable submission context with a mutable lifecycle projection."""

    __tablename__: ClassVar[str] = "task_approval_requests"
    __table_args__ = (
        Index("ix_task_approval_requests_task_state", "task_id", "state"),
        Index("ix_task_approval_requests_company_state", "company_id", "state"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    submitted_task_version: int = Field(nullable=False)
    state: str = Field(default="pending", max_length=32, index=True)
    requested_by: Optional[str] = Field(default=None, max_length=64, index=True)
    requested_at: datetime = Field(default_factory=utcnow, index=True)
    snapshot: str = Field(sa_column=Column(Text, nullable=False))
    superseded_at: Optional[datetime] = Field(default=None)
    closed_at: Optional[datetime] = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class ApprovalDecision(SQLModel, table=True):
    """Append-only decision made against one approval request snapshot."""

    __tablename__: ClassVar[str] = "task_approval_decisions"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    request_id: int = Field(
        sa_column=Column(Integer, ForeignKey("task_approval_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    decision: str = Field(max_length=32, index=True)
    decided_by: Optional[str] = Field(default=None, max_length=64, index=True)
    reason: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    evaluated_task_version: int = Field(nullable=False)
    snapshot: str = Field(sa_column=Column(Text, nullable=False))
    created_at: datetime = Field(default_factory=utcnow, index=True)
