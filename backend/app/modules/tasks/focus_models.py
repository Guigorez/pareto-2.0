"""Persistence models for the user's daily plan and focus mode.

These tables intentionally sit next to tasks instead of in the widget layer.
The web app, Windows widget and future integrations therefore share the same
queue, focus session and activity history.
"""

from datetime import date, datetime
from typing import ClassVar, Optional

from sqlalchemy import Column, ForeignKey, Index, Integer, Text, UniqueConstraint, text
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class DailyPlan(SQLModel, table=True):
    """One personal plan per company/user/day."""

    __tablename__: ClassVar[str] = "daily_plans"
    __table_args__ = (
        UniqueConstraint("company_id", "user_id", "local_date", name="uq_daily_plan_company_user_date"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    user_id: str = Field(index=True, max_length=64)
    local_date: date = Field(index=True)
    timezone: str = Field(default="America/Sao_Paulo", max_length=64)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class DailyPlanItem(SQLModel, table=True):
    """A task commitment in a user's daily plan."""

    __tablename__: ClassVar[str] = "daily_plan_items"
    __table_args__ = (
        UniqueConstraint("daily_plan_id", "task_id", name="uq_daily_plan_item_task"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    daily_plan_id: int = Field(foreign_key="daily_plans.id", index=True)
    task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), index=True, nullable=False)
    )
    position: int = Field(default=0, index=True)
    commitment_status: str = Field(default="queued", max_length=24)  # queued, active, completed, blocked, displaced
    source: str = Field(default="manual", max_length=24)  # manual, focus, import
    scheduled_start_at: Optional[datetime] = Field(default=None)
    scheduled_end_at: Optional[datetime] = Field(default=None)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class FocusSession(SQLModel, table=True):
    """A single uninterrupted focus interval for a user and task."""

    __tablename__: ClassVar[str] = "focus_sessions"
    __table_args__ = (
        # The service makes the transition friendly; the database makes the
        # invariant safe under two simultaneous clicks/clients.
        Index(
            "uq_focus_sessions_active_user",
            "company_id",
            "user_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
            sqlite_where=text("ended_at IS NULL"),
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    user_id: str = Field(index=True, max_length=64)
    task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), index=True, nullable=False)
    )
    started_at: datetime = Field(default_factory=utcnow, index=True)
    ended_at: Optional[datetime] = Field(default=None, index=True)
    end_reason: Optional[str] = Field(default=None, max_length=24)
    source_client: str = Field(default="web", max_length=24)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TaskFocusPlan(SQLModel, table=True):
    """Durable execution contract shared by web, widget and AI assistants."""

    __tablename__: ClassVar[str] = "task_focus_plans"
    __table_args__ = (
        UniqueConstraint("task_id", name="uq_task_focus_plan_task"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), index=True, nullable=False)
    )
    objective: str = Field(sa_column=Column(Text, nullable=False))
    next_action: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    completion_criteria: str = Field(default="[]", sa_column=Column(Text, nullable=False))
    evidence: str = Field(default="[]", sa_column=Column(Text, nullable=False))
    source: str = Field(default="manual", max_length=24)  # manual, ai, imported
    version: int = Field(default=1)
    created_by: str = Field(index=True, max_length=64)
    updated_by: str = Field(index=True, max_length=64)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TaskActivity(SQLModel, table=True):
    """Audit trail for focus and workflow actions."""

    __tablename__: ClassVar[str] = "task_activity"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), index=True, nullable=False)
    )
    actor_id: str = Field(index=True, max_length=64)
    event_type: str = Field(index=True, max_length=40)
    source_client: str = Field(default="web", max_length=24)
    reason: Optional[str] = Field(default=None, max_length=255)
    from_status: Optional[str] = Field(default=None, max_length=24)
    to_status: Optional[str] = Field(default=None, max_length=24)
    payload: Optional[str] = Field(default=None)
    created_at: datetime = Field(default_factory=utcnow, index=True)
