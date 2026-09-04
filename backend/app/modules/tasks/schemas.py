"""
Task and Calendar Event Schemas
================================
Pydantic schemas for request/response validation.
"""

from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


TaskStatus = Literal[
    "backlog",
    "inbox",
    "planned",
    "todo",
    "in_progress",
    "waiting_third_party",
    "review",
    "blocked",
    "done",
    "canceled",
]

# =============================================================================
# USER SCHEMAS (embedded in tasks)
# =============================================================================

class UserSchema(BaseModel):
    id: str
    name: str
    avatar: Optional[str] = None
    role: Optional[str] = None


class TaskResponsibilitySchema(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    team_id: Optional[int] = None
    function_id: Optional[int] = None


class SubtaskSchema(BaseModel):
    id: str
    title: str
    completed: bool = False


class TaskChecklistItemCreate(BaseModel):
    """Create one normalized completion criterion."""

    title: str = Field(min_length=1, max_length=255)
    position: Optional[int] = Field(default=None, ge=0)
    required: bool = True
    expected_version: Optional[int] = Field(default=None, ge=1)


class TaskChecklistItemUpdate(BaseModel):
    """Edit or complete one normalized criterion."""

    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    position: Optional[int] = Field(default=None, ge=0)
    required: Optional[bool] = None
    completed: Optional[bool] = None
    expected_version: Optional[int] = Field(default=None, ge=1)


class TaskChecklistItemResponse(BaseModel):
    id: int
    task_id: int
    title: str
    position: int
    required: bool
    completed: bool
    completed_by: Optional[str] = None
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TaskChecklistTemplateItemInput(BaseModel):
    """One criterion supplied when managing a responsibility template."""

    title: str = Field(min_length=1, max_length=255)
    position: int = Field(default=0, ge=0)
    required: bool = True


class TaskChecklistTemplateUpsert(BaseModel):
    """Replace a responsibility's template atomically."""

    name: str = Field(min_length=1, max_length=160)
    description: Optional[str] = Field(default=None, max_length=1000)
    is_active: bool = True
    items: List[TaskChecklistTemplateItemInput] = Field(default_factory=list, max_length=100)
    expected_version: Optional[int] = Field(default=None, ge=1)


class TaskChecklistTemplateResponse(BaseModel):
    id: int
    company_id: int
    responsibility_id: int
    name: str
    description: Optional[str] = None
    version: int
    is_active: bool
    created_by: Optional[str] = None
    updated_by: Optional[str] = None
    items: List[TaskChecklistTemplateItemInput] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TaskDependencyCreate(BaseModel):
    """Declare a task prerequisite."""

    depends_on_task_id: int = Field(gt=0)
    dependency_type: Literal["blocks"] = "blocks"
    expected_version: Optional[int] = Field(default=None, ge=1)


class TaskDependencyResponse(BaseModel):
    id: int
    task_id: int
    depends_on_task_id: int
    dependency_type: str
    created_by: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# =============================================================================
# TASK SCHEMAS
# =============================================================================

class TaskBase(BaseModel):
    title: str
    board_id: Optional[int] = None
    description: Optional[str] = None
    status: TaskStatus = "todo"
    priority: str = "medium"
    start_date: Optional[date] = None
    due_date: Optional[date] = None
    completed_at: Optional[datetime] = None
    project: Optional[str] = None
    visibility_scope: str = "general"  # general, team, personal
    owner_id: Optional[str] = None
    team_id: Optional[str] = None
    responsibility_id: Optional[int] = None
    edit_lock_user_id: Optional[str] = None
    edit_lock_at: Optional[datetime] = None
    tags: List[str] = Field(default_factory=list)
    assignees: List[UserSchema] = Field(default_factory=list)
    subtasks: List[SubtaskSchema] = Field(default_factory=list)
    requires_evidence: bool = False
    waiting_third_party_since: Optional[datetime] = None
    waiting_third_party_entity: Optional[str] = None
    evidence_text: Optional[str] = None
    evidence_url: Optional[str] = None
    evidence_protocol: Optional[str] = None
    evidence_registered_by: Optional[str] = None
    evidence_registered_at: Optional[datetime] = None


class TaskCreate(TaskBase):
    """Schema for creating a new task."""
    pass


class TaskUpdate(BaseModel):
    """Schema for updating a task (all fields optional)."""
    board_id: Optional[int] = None
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[TaskStatus] = None
    priority: Optional[str] = None
    start_date: Optional[date] = None
    due_date: Optional[date] = None
    project: Optional[str] = None
    visibility_scope: Optional[str] = None
    owner_id: Optional[str] = None
    team_id: Optional[str] = None
    responsibility_id: Optional[int] = None
    edit_lock_user_id: Optional[str] = None
    edit_lock_at: Optional[datetime] = None
    tags: Optional[List[str]] = None
    assignees: Optional[List[UserSchema]] = None
    subtasks: Optional[List[SubtaskSchema]] = None
    requires_evidence: Optional[bool] = None
    waiting_third_party_since: Optional[datetime] = None
    waiting_third_party_entity: Optional[str] = None
    evidence_text: Optional[str] = None
    evidence_url: Optional[str] = None
    evidence_protocol: Optional[str] = None
    expected_version: Optional[int] = Field(default=None, ge=1, description="Versão lida pelo cliente antes da mutação.")


class TaskEvidenceRegister(BaseModel):
    """Payload for registering evidence on an external task."""
    evidence_text: Optional[str] = Field(default=None, max_length=2000)
    evidence_url: Optional[str] = Field(default=None, max_length=500)
    evidence_protocol: Optional[str] = Field(default=None, max_length=100)


class TaskApprovalDecision(BaseModel):
    """Supervisor decision kept separate from the Kanban status."""

    decision: Literal["approve", "changes_requested", "reopen"]
    reason: Optional[str] = Field(default=None, max_length=1000)


class TaskResponse(TaskBase):
    """Schema for task response."""
    id: int
    approval_state: str
    approval_requested_by: Optional[str] = None
    approval_requested_at: Optional[datetime] = None
    approval_decided_by: Optional[str] = None
    approval_decided_at: Optional[datetime] = None
    approval_reason: Optional[str] = None
    version: int
    archived_at: Optional[datetime] = None
    archived_by: Optional[str] = None
    archive_reason: Optional[str] = None
    blocked_from_status: Optional[str] = None
    blocked_at: Optional[datetime] = None
    blocked_by: Optional[str] = None
    blocked_reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TaskWorkloadResponse(BaseModel):
    """Deterministic workload projection used by supervisory suggestions."""

    user_id: str
    name: str
    avatar: Optional[str] = None
    active_tasks: int = 0
    overdue_tasks: int = 0
    due_soon_tasks: int = 0
    workload_score: int = 0


class TaskRedistributionSuggestionResponse(BaseModel):
    """A non-mutating recommendation for an actionable shared task."""

    task_id: int
    task_title: str
    team_id: Optional[str] = None
    reason: str
    candidates: List[TaskWorkloadResponse] = Field(default_factory=list)
    generated_at: datetime


# =============================================================================
# BOARD SCHEMAS
# =============================================================================

class BoardCreate(BaseModel):
    name: str
    description: Optional[str] = None


class BoardResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# =============================================================================
# TAG SCHEMAS
# =============================================================================

class TaskTagCreate(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    color: str = Field(default="#64748b", pattern=r"^#[0-9a-fA-F]{6}$")


class TaskTagResponse(BaseModel):
    id: int
    title: str
    color: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# =============================================================================
# CALENDAR EVENT SCHEMAS
# =============================================================================

class CalendarEventBase(BaseModel):
    title: str
    description: Optional[str] = None
    start_date: datetime
    end_date: datetime
    event_type: str = "other"  # meeting, reminder, task, other
    color: Optional[str] = None
    meet_url: Optional[str] = None
    platform: Optional[str] = None


class CalendarEventCreate(CalendarEventBase):
    """Schema for creating a new calendar event."""
    pass


class CalendarEventUpdate(BaseModel):
    """Schema for updating a calendar event (all fields optional)."""
    title: Optional[str] = None
    description: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    event_type: Optional[str] = None
    color: Optional[str] = None
    meet_url: Optional[str] = None
    platform: Optional[str] = None


class CalendarEventResponse(CalendarEventBase):
    """Schema for calendar event response."""
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# =============================================================================
# BOARD COLUMN SCHEMAS
# =============================================================================

class BoardColumnBase(BaseModel):
    id: str
    title: str
    order: int
    color: Optional[str] = None


class BoardColumnCreate(BoardColumnBase):
    """Schema for creating a new column."""
    pass


class BoardColumnUpdate(BaseModel):
    """Schema for updating a column."""
    title: Optional[str] = None
    order: Optional[int] = None
    color: Optional[str] = None


class BoardColumnResponse(BoardColumnBase):
    """Schema for column response."""
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
