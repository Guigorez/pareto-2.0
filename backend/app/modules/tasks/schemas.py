"""
Task and Calendar Event Schemas
================================
Pydantic schemas for request/response validation.
"""

from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict


# =============================================================================
# USER SCHEMAS (embedded in tasks)
# =============================================================================

class UserSchema(BaseModel):
    id: str
    name: str
    avatar: Optional[str] = None


class SubtaskSchema(BaseModel):
    id: str
    title: str
    completed: bool = False


# =============================================================================
# TASK SCHEMAS
# =============================================================================

class TaskBase(BaseModel):
    title: str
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
    edit_lock_user_id: Optional[str] = None
    edit_lock_at: Optional[datetime] = None
    tags: Optional[List[str]] = None
    assignees: Optional[List[UserSchema]] = None
    subtasks: Optional[List[SubtaskSchema]] = None


class TaskResponse(TaskBase):
    """Schema for task response."""
    id: int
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
