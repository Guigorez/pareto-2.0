"""
Task and Calendar Event Service
================================
CRUD operations for tasks and calendar events using async SQLAlchemy.
"""

import json
from datetime import datetime
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.tasks.models import Task, CalendarEvent
from app.modules.tasks.schemas import (
    TaskCreate, TaskUpdate, TaskResponse,
    CalendarEventCreate, CalendarEventUpdate
)


# =============================================================================
# HELPERS FOR JSON SERIALIZATION
# =============================================================================

def serialize_json_field(data) -> Optional[str]:
    """Convert Python object to JSON string for storage."""
    if data is None:
        return None
    if isinstance(data, str):
        return data
    return json.dumps(data, ensure_ascii=False)


def deserialize_json_field(data: Optional[str], default=None):
    """Convert JSON string from storage to Python object."""
    if data is None:
        return default if default is not None else []
    if isinstance(data, (list, dict)):
        return data
    try:
        return json.loads(data)
    except (json.JSONDecodeError, TypeError):
        return default if default is not None else []


# =============================================================================
# TASK CRUD
# =============================================================================

async def get_tasks(
    db: AsyncSession,
    status: Optional[str] = None,
    due_date: Optional[str] = None
) -> List[Task]:
    """Get all tasks, optionally filtered by status or due_date."""
    query = select(Task).order_by(Task.created_at.desc())
    
    if status:
        query = query.where(Task.status == status)
    if due_date:
        query = query.where(Task.due_date == due_date)
    
    result = await db.execute(query)
    return list(result.scalars().all())


async def get_task_by_id(db: AsyncSession, task_id: int) -> Optional[Task]:
    """Get a single task by ID."""
    result = await db.execute(select(Task).where(Task.id == task_id))
    return result.scalar_one_or_none()


async def create_task(db: AsyncSession, task_data: TaskCreate) -> Task:
    """Create a new task."""
    # Serialize JSON fields to strings
    task = Task(
        title=task_data.title,
        description=task_data.description,
        status=task_data.status,
        priority=task_data.priority,
        start_date=task_data.start_date,
        due_date=task_data.due_date,
        project=task_data.project,
        tags=serialize_json_field(task_data.tags),
        assignees=serialize_json_field([a.model_dump() for a in task_data.assignees]),
        subtasks=serialize_json_field([s.model_dump() for s in task_data.subtasks]),
    )
    db.add(task)
    await db.flush()
    await db.refresh(task)
    return task


async def update_task(
    db: AsyncSession,
    task_id: int,
    task_data: TaskUpdate
) -> Optional[Task]:
    """Update an existing task."""
    task = await get_task_by_id(db, task_id)
    if not task:
        return None
    
    update_data = task_data.model_dump(exclude_unset=True)
    
    # Update simple fields
    for field in ['title', 'description', 'status', 'priority', 'start_date', 'due_date', 'project']:
        if field in update_data:
            setattr(task, field, update_data[field])
    
    # Handle JSON fields
    if 'tags' in update_data and update_data['tags'] is not None:
        task.tags = serialize_json_field(update_data['tags'])
    if 'assignees' in update_data and update_data['assignees'] is not None:
        task.assignees = serialize_json_field([a.model_dump() if hasattr(a, 'model_dump') else a for a in task_data.assignees])
    if 'subtasks' in update_data and update_data['subtasks'] is not None:
        task.subtasks = serialize_json_field([s.model_dump() if hasattr(s, 'model_dump') else s for s in task_data.subtasks])
    
    task.updated_at = datetime.utcnow()
    await db.flush()
    await db.refresh(task)
    return task


async def delete_task(db: AsyncSession, task_id: int) -> bool:
    """Delete a task by ID."""
    task = await get_task_by_id(db, task_id)
    if not task:
        return False
    
    await db.delete(task)
    await db.flush()
    return True


# =============================================================================
# TASK RESPONSE CONVERSION
# =============================================================================

def task_to_response(task: Task) -> dict:
    """Convert a Task model to response dict with deserialized JSON fields."""
    return {
        "id": task.id,
        "title": task.title,
        "description": task.description,
        "status": task.status,
        "priority": task.priority,
        "start_date": task.start_date,
        "due_date": task.due_date,
        "project": task.project,
        "tags": deserialize_json_field(task.tags, []),
        "assignees": deserialize_json_field(task.assignees, []),
        "subtasks": deserialize_json_field(task.subtasks, []),
        "created_at": task.created_at,
        "updated_at": task.updated_at,
    }


# =============================================================================
# CALENDAR EVENT CRUD
# =============================================================================

async def get_events(
    db: AsyncSession,
    start: Optional[str] = None,
    end: Optional[str] = None
) -> List[CalendarEvent]:
    """Get all calendar events, optionally filtered by date range."""
    query = select(CalendarEvent).order_by(CalendarEvent.start_date)
    
    if start:
        query = query.where(CalendarEvent.start_date >= start)
    if end:
        query = query.where(CalendarEvent.end_date <= end)
    
    result = await db.execute(query)
    return list(result.scalars().all())


async def get_event_by_id(db: AsyncSession, event_id: int) -> Optional[CalendarEvent]:
    """Get a single calendar event by ID."""
    result = await db.execute(select(CalendarEvent).where(CalendarEvent.id == event_id))
    return result.scalar_one_or_none()


async def create_event(db: AsyncSession, event_data: CalendarEventCreate) -> CalendarEvent:
    """Create a new calendar event."""
    event = CalendarEvent(**event_data.model_dump())
    db.add(event)
    await db.flush()
    await db.refresh(event)
    return event


async def update_event(
    db: AsyncSession,
    event_id: int,
    event_data: CalendarEventUpdate
) -> Optional[CalendarEvent]:
    """Update an existing calendar event."""
    event = await get_event_by_id(db, event_id)
    if not event:
        return None
    
    update_data = event_data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(event, field, value)
    
    event.updated_at = datetime.utcnow()
    await db.flush()
    await db.refresh(event)
    return event


async def delete_event(db: AsyncSession, event_id: int) -> bool:
    """Delete a calendar event by ID."""
    event = await get_event_by_id(db, event_id)
    if not event:
        return False
    
    await db.delete(event)
    await db.flush()
    return True
