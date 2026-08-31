"""
Task and Calendar Event Schemas
================================
Pydantic schemas for request/response validation.
"""

from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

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


# =============================================================================
# TASK SCHEMAS
# =============================================================================

class TaskBase(BaseModel):
    title: str
    board_id: Optional[int] = None
    description: Optional[str] = None
    status: str = "todo"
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
    tags: List[str] = []
    assignees: List[UserSchema] = []
    subtasks: List[SubtaskSchema] = []


class TaskCreate(TaskBase):
    """Schema for creating a new task."""
    pass


class TaskUpdate(BaseModel):
    """Schema for updating a task (all fields optional)."""
    board_id: Optional[int] = None
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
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
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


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
