"""
Task and Calendar Event Models
==============================
SQLModel ORM models for persisting tasks and calendar events.
"""

from datetime import date, datetime
from typing import Optional
from sqlmodel import Field, SQLModel


class Task(SQLModel, table=True):
    """Task model for Kanban board persistence."""
    __tablename__ = "tasks"

    id: Optional[int] = Field(default=None, primary_key=True)
    
    # Core fields
    title: str = Field(max_length=255)
    description: Optional[str] = Field(default=None)
    status: str = Field(default="todo")  # todo, in_progress, review, done
    priority: str = Field(default="medium")  # low, medium, high, urgent
    
    # Dates
    start_date: Optional[date] = Field(default=None)
    due_date: Optional[date] = Field(default=None)
    completed_at: Optional[datetime] = Field(default=None)  # When task was marked as done
    
    # Organization
    project: Optional[str] = Field(default=None, max_length=100)
    tags: Optional[str] = Field(default=None)  # JSON string stored as text
    
    # Assignees stored as JSON string
    assignees: Optional[str] = Field(default=None)  # JSON string
    
    # Subtasks stored as JSON string
    subtasks: Optional[str] = Field(default=None)  # JSON string
    
    # Metadata
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class CalendarEvent(SQLModel, table=True):
    """Calendar event model for meetings, reminders, etc."""
    __tablename__ = "calendar_events"

    id: Optional[int] = Field(default=None, primary_key=True)
    
    # Core fields
    title: str = Field(max_length=255)
    description: Optional[str] = Field(default=None)
    
    # Date/Time
    start_date: datetime  # Full datetime for events
    end_date: datetime
    
    # Type: meeting, reminder, task, other
    event_type: str = Field(default="other")
    color: Optional[str] = Field(default=None, max_length=20)
    
    # Metadata
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class BoardColumn(SQLModel, table=True):
    """Kanban board column model."""
    __tablename__ = "board_columns"

    id: str = Field(primary_key=True)
    title: str = Field(max_length=50)
    order: int = Field(default=0)
    color: Optional[str] = Field(default=None, max_length=20)
    
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
