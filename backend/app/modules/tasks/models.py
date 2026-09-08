"""
Task and Calendar Event Models
==============================
SQLModel ORM models for persisting tasks and calendar events.
"""

from datetime import date, datetime
from typing import ClassVar, Optional

from sqlalchemy import Column, ForeignKey, Index, Integer
from sqlmodel import Field, SQLModel, Text, UniqueConstraint

from app.core.time import utcnow


class TaskBoard(SQLModel, table=True):
    """A named workspace that groups tasks into an operational board."""

    __tablename__: ClassVar[str] = "task_boards"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    name: str = Field(max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TaskTag(SQLModel, table=True):
    """Company-owned label definition used to classify task work."""

    __tablename__: ClassVar[str] = "task_tags"
    __table_args__ = (
        UniqueConstraint("company_id", "title", name="uq_task_tag_company_title"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    title: str = Field(max_length=80)
    color: str = Field(default="#64748b", max_length=7)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Task(SQLModel, table=True):
    """Task model for Kanban board persistence."""
    __tablename__: ClassVar[str] = "tasks"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    
    # Core fields
    title: str = Field(max_length=255)
    description: Optional[str] = Field(default=None)
    status: str = Field(default="todo")  # backlog, inbox, planned, todo, in_progress, review, blocked, done, canceled
    priority: str = Field(default="medium")  # low, medium, high, urgent

    # Approval is deliberately separate from the Kanban status. A task may be
    # done operationally while still waiting for a supervisor decision.
    approval_state: str = Field(default="not_required", index=True, max_length=32)
    approval_requested_by: Optional[str] = Field(default=None, index=True, max_length=64)
    approval_requested_at: Optional[datetime] = Field(default=None, index=True)
    approval_decided_by: Optional[str] = Field(default=None, index=True, max_length=64)
    approval_decided_at: Optional[datetime] = Field(default=None, index=True)
    approval_reason: Optional[str] = Field(default=None, max_length=1000)

    # Aggregate lifecycle. ``version`` changes on every persisted mutation so
    # clients can reject stale writes instead of silently overwriting work.
    version: int = Field(default=1, nullable=False)
    archived_at: Optional[datetime] = Field(default=None, index=True)
    archived_by: Optional[str] = Field(default=None, index=True, max_length=64)
    archive_reason: Optional[str] = Field(default=None, max_length=1000)
    blocked_from_status: Optional[str] = Field(default=None, max_length=24)
    blocked_at: Optional[datetime] = Field(default=None, index=True)
    blocked_by: Optional[str] = Field(default=None, index=True, max_length=64)
    blocked_reason: Optional[str] = Field(default=None, max_length=1000)
    
    # Dates
    start_date: Optional[date] = Field(default=None)
    due_date: Optional[date] = Field(default=None)
    completed_at: Optional[datetime] = Field(default=None)  # When task was marked as done
    
    # Organization
    board_id: Optional[int] = Field(default=None, foreign_key="task_boards.id", index=True)
    project: Optional[str] = Field(default=None, max_length=100)
    tags: Optional[str] = Field(default=None)  # JSON string stored as text

    # Access control (multi-user)
    visibility_scope: str = Field(default="general", index=True)  # general, team, personal
    owner_id: Optional[str] = Field(default=None, index=True, max_length=64)
    team_id: Optional[str] = Field(default=None, index=True, max_length=64)
    responsibility_id: Optional[int] = Field(default=None, foreign_key="operational_responsibilities.id", index=True)

    # Edit lock (avoid concurrent edits)
    edit_lock_user_id: Optional[str] = Field(default=None, index=True, max_length=64)
    edit_lock_at: Optional[datetime] = Field(default=None)
    
    # Assignees stored as JSON string
    assignees: Optional[str] = Field(default=None)  # JSON string
    
    # Subtasks stored as JSON string
    subtasks: Optional[str] = Field(default=None)  # JSON string
    
    # Metadata
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)

    # External activities & evidence requirements
    requires_evidence: bool = Field(default=False, nullable=False)
    waiting_third_party_since: Optional[datetime] = Field(default=None, index=True)
    waiting_third_party_entity: Optional[str] = Field(default=None, max_length=120)
    evidence_text: Optional[str] = Field(default=None, sa_type=Text)
    evidence_url: Optional[str] = Field(default=None, max_length=500)
    evidence_protocol: Optional[str] = Field(default=None, max_length=100)
    evidence_registered_by: Optional[str] = Field(default=None, index=True, max_length=64)
    evidence_registered_at: Optional[datetime] = Field(default=None, index=True)


class TaskAssignee(SQLModel, table=True):
    """Normalized task assignments.

    ``Task.assignees`` remains as a compatibility projection while existing
    data is migrated. Authorization-aware queries can use this table without
    parsing client-shaped JSON.
    """

    __tablename__: ClassVar[str] = "task_assignees"
    __table_args__ = (
        UniqueConstraint("task_id", "user_id", name="uq_task_assignee_user"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    task_id: int = Field(foreign_key="tasks.id", index=True)
    user_id: str = Field(index=True, max_length=64)
    role: str = Field(default="collaborator", max_length=24)  # primary, collaborator, supervisor
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TaskChecklistTemplate(SQLModel, table=True):
    """Reusable starting checklist owned by an operational responsibility."""

    __tablename__: ClassVar[str] = "task_checklist_templates"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "responsibility_id",
            name="uq_task_checklist_template_company_responsibility",
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    responsibility_id: int = Field(
        foreign_key="operational_responsibilities.id", index=True
    )
    name: str = Field(max_length=160)
    description: Optional[str] = Field(default=None, max_length=1000)
    version: int = Field(default=1, nullable=False)
    is_active: bool = Field(default=True, index=True)
    created_by: Optional[str] = Field(default=None, max_length=64, index=True)
    updated_by: Optional[str] = Field(default=None, max_length=64, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TaskChecklistTemplateItem(SQLModel, table=True):
    """One criterion inside a responsibility checklist template."""

    __tablename__: ClassVar[str] = "task_checklist_template_items"

    id: Optional[int] = Field(default=None, primary_key=True)
    template_id: int = Field(
        foreign_key="task_checklist_templates.id", index=True
    )
    title: str = Field(max_length=255)
    position: int = Field(default=0, index=True)
    required: bool = Field(default=True, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TaskChecklistItem(SQLModel, table=True):
    """A normalized, auditable completion criterion for a task.

    ``Task.subtasks`` remains a compatibility projection for older clients;
    new workflow gates use this table so completion criteria are queryable and
    do not depend on client-shaped JSON.
    """

    __tablename__: ClassVar[str] = "task_checklist_items"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    title: str = Field(max_length=255)
    position: int = Field(default=0, index=True)
    required: bool = Field(default=True, index=True)
    completed: bool = Field(default=False, index=True)
    completed_by: Optional[str] = Field(default=None, max_length=64, index=True)
    completed_at: Optional[datetime] = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TaskDependency(SQLModel, table=True):
    """A persisted prerequisite relationship between two tasks."""

    __tablename__: ClassVar[str] = "task_dependencies"
    __table_args__ = (
        UniqueConstraint(
            "task_id",
            "depends_on_task_id",
            name="uq_task_dependency_pair",
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    depends_on_task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    dependency_type: str = Field(default="blocks", max_length=24, index=True)
    created_by: Optional[str] = Field(default=None, max_length=64, index=True)
    created_at: datetime = Field(default_factory=utcnow, index=True)


class CalendarEvent(SQLModel, table=True):
    """Calendar event model for meetings, reminders, etc."""
    __tablename__: ClassVar[str] = "calendar_events"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    
    # Core fields
    title: str = Field(max_length=255)
    description: Optional[str] = Field(default=None)
    
    # Date/Time
    start_date: datetime  # Full datetime for events
    end_date: datetime
    
    # Type: meeting, reminder, task, other
    event_type: str = Field(default="other")
    color: Optional[str] = Field(default=None, max_length=20)
    
    # Video conferencing & External Sync
    meet_url: Optional[str] = Field(default=None)
    platform: Optional[str] = Field(default=None, max_length=50)
    external_id: Optional[str] = Field(default=None, max_length=255, index=True)
    
    # Metadata
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class BoardColumn(SQLModel, table=True):
    """Kanban board column model."""
    __tablename__: ClassVar[str] = "board_columns"

    id: str = Field(primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    title: str = Field(max_length=50)
    order: int = Field(default=0)
    color: Optional[str] = Field(default=None, max_length=20)
    
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TaskResourceLink(SQLModel, table=True):
    """Operational resource attached to a task for automated context and verification.

    Links do NOT grant access. Reading the resource or applying actions against it
    always revalidates the actor's capabilities and company boundaries.
    """

    __tablename__: ClassVar[str] = "task_resource_links"
    __table_args__ = (
        Index("ix_task_resource_links_task", "company_id", "task_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    task_id: int = Field(
        sa_column=Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    )
    resource_type: str = Field(index=True, max_length=64)  # financial_period, financial_posting, etc.
    resource_id: Optional[str] = Field(default=None, max_length=128, index=True)
    parameters: str = Field(default="{}", sa_column=Column(Text, nullable=False))
    purpose: str = Field(default="verification", max_length=64)  # verification, context, target
    created_by: str = Field(max_length=64, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
