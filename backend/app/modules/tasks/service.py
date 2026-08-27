"""
Task and Calendar Event Service
================================
CRUD operations for tasks and calendar events using async SQLAlchemy.
"""

import json
from datetime import datetime, timedelta
from typing import Any, List, Optional, cast

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.tasks.models import BoardColumn, CalendarEvent, Task
from app.modules.tasks.schemas import (
    BoardColumnCreate,
    BoardColumnUpdate,
    CalendarEventCreate,
    CalendarEventUpdate,
    TaskCreate,
    TaskUpdate,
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
    company_id: int,
    status: Optional[str] = None,
    due_date: Optional[str] = None,
    scope: Optional[str] = None,
    owner_id: Optional[str] = None,
    team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
) -> List[Task]:
    """Get all tasks, optionally filtered by status or due_date."""
    query = select(Task).where(cast(Any, Task.company_id) == company_id).order_by(cast(Any, Task.created_at).desc())
    
    if status:
        query = query.where(cast(Any, Task.status) == status)
    if due_date:
        query = query.where(cast(Any, Task.due_date) == due_date)

    if scope == "general":
        query = query.where(cast(Any, Task.visibility_scope) == "general")
    elif scope == "team":
        if team_id:
            query = query.where(
                cast(Any, Task.visibility_scope) == "team",
                cast(Any, Task.team_id) == team_id,
            )
        elif actor_teams:
            query = query.where(
                cast(Any, Task.visibility_scope) == "team",
                cast(Any, Task.team_id).in_(actor_teams),
            )
    elif scope == "personal" and owner_id:
        query = query.where(
            cast(Any, Task.visibility_scope) == "personal",
            cast(Any, Task.owner_id) == owner_id,
        )
    elif scope is None:
        # Default: show all non-personal plus own personal
        if owner_id:
            query = query.where(
                (cast(Any, Task.visibility_scope) != "personal")
                | ((cast(Any, Task.visibility_scope) == "personal") & (cast(Any, Task.owner_id) == owner_id))
            )
        else:
            query = query.where(cast(Any, Task.visibility_scope) != "personal")

    if scope == "personal":
        # Personal scope requires user ID and prevents seeing others' tasks
        if owner_id:
             query = query.where(
                cast(Any, Task.visibility_scope) == "personal",
                cast(Any, Task.owner_id) == owner_id,
            )
        else:
             # Should not happen via API due to schema validation, but safe fallback
             return []
    
    result = await db.execute(query)
    return list(result.scalars().all())


async def get_task_by_id(db: AsyncSession, task_id: int, company_id: int) -> Optional[Task]:
    """Get a single task by ID."""
    result = await db.execute(select(Task).where(
        cast(Any, Task.id) == task_id,
        cast(Any, Task.company_id) == company_id,
    ))
    return result.scalar_one_or_none()


async def create_task(
    db: AsyncSession,
    company_id: int,
    task_data: TaskCreate,
    actor_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
) -> Task:
    """Create a new task."""
    if actor_role == "supervisor":
        raise PermissionError("Supervisor cannot create tasks")

    _validate_visibility(task_data.visibility_scope, task_data.owner_id, task_data.team_id)

    if task_data.visibility_scope == "personal" and actor_id and task_data.owner_id != actor_id:
        raise PermissionError("Cannot create personal task for another user")

    if actor_role != "admin" and task_data.visibility_scope != "personal":
        if task_data.team_id and actor_teams and task_data.team_id not in actor_teams:
            raise PermissionError("Cannot create task outside your teams")
    # Serialize JSON fields to strings
    task = Task(
        company_id=company_id,
        title=task_data.title,
        description=task_data.description,
        status=task_data.status,
        priority=task_data.priority,
        start_date=task_data.start_date,
        due_date=task_data.due_date,
        project=task_data.project,
        visibility_scope=task_data.visibility_scope,
        owner_id=task_data.owner_id,
        team_id=task_data.team_id,
        tags=serialize_json_field(task_data.tags),
        assignees=serialize_json_field([a.model_dump() for a in (task_data.assignees or [])]),
        subtasks=serialize_json_field([s.model_dump() for s in (task_data.subtasks or [])]),
    )
    db.add(task)
    await db.flush()
    await db.refresh(task)
    return task


async def update_task(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    task_data: TaskUpdate,
    actor_id: Optional[str] = None,
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
) -> Optional[Task]:
    """Update an existing task."""
    task = await get_task_by_id(db, task_id, company_id)
    if not task:
        return None

    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams):
        raise PermissionError("Not allowed to edit this task")

    now = utcnow()
    if _is_lock_active(task, now) and (actor_id is None or task.edit_lock_user_id != actor_id):
        raise RuntimeError("Task is locked by another user")
    
    update_data = task_data.model_dump(exclude_unset=True)
    
    # Track if status is changing to/from done
    old_status = task.status
    new_status = update_data.get('status', old_status)
    
    # Update simple fields
    for field in ['title', 'description', 'status', 'priority', 'start_date', 'due_date', 'project', 'visibility_scope', 'owner_id', 'team_id']:
        if field in update_data:
            setattr(task, field, update_data[field])

    if 'visibility_scope' in update_data or 'owner_id' in update_data or 'team_id' in update_data:
        _validate_visibility(task.visibility_scope, task.owner_id, task.team_id)
    
    # Handle completed_at: set when done, clear when restored
    if new_status == 'done' and old_status != 'done':
        task.completed_at = utcnow()
    elif new_status != 'done' and old_status == 'done':
        task.completed_at = None
    
    # Handle JSON fields
    if 'tags' in update_data and update_data['tags'] is not None:
        task.tags = serialize_json_field(update_data['tags'])
    if 'assignees' in update_data and update_data['assignees'] is not None:
        assignees = update_data.get("assignees")
        task.assignees = serialize_json_field([
            a.model_dump() if hasattr(a, "model_dump") else a for a in (assignees or [])
        ])
    if 'subtasks' in update_data and update_data['subtasks'] is not None:
        subtasks = update_data.get("subtasks")
        task.subtasks = serialize_json_field([
            s.model_dump() if hasattr(s, "model_dump") else s for s in (subtasks or [])
        ])
    
    if actor_id is not None:
        task.edit_lock_user_id = actor_id
        task.edit_lock_at = now
    task.updated_at = now
    await db.flush()
    await db.refresh(task)
    return task


async def delete_task(
    db: AsyncSession,
    task_id: int,
    company_id: int,
    actor_id: Optional[str] = None,
    actor_team_id: Optional[str] = None,
    actor_role: Optional[str] = None,
    actor_teams: Optional[List[str]] = None,
) -> bool:
    """Delete a task by ID."""
    task = await get_task_by_id(db, task_id, company_id)
    if not task:
        return False
    if not _can_edit_task(task, actor_id, actor_team_id, actor_role, actor_teams):
        raise PermissionError("Not allowed to delete this task")

    now = utcnow()
    if _is_lock_active(task, now) and (actor_id is None or task.edit_lock_user_id != actor_id):
        raise RuntimeError("Task is locked by another user")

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
        "completed_at": task.completed_at,
        "project": task.project,
        "visibility_scope": task.visibility_scope,
        "owner_id": task.owner_id,
        "team_id": task.team_id,
        "edit_lock_user_id": task.edit_lock_user_id,
        "edit_lock_at": task.edit_lock_at,
        "tags": deserialize_json_field(task.tags, []),
        "assignees": deserialize_json_field(task.assignees, []),
        "subtasks": deserialize_json_field(task.subtasks, []),
        "created_at": task.created_at,
        "updated_at": task.updated_at,
    }


def _validate_visibility(scope: str, owner_id: Optional[str], team_id: Optional[str]) -> None:
    if scope not in {"general", "team", "personal"}:
        raise ValueError("invalid visibility scope")
    if scope == "personal" and not owner_id:
        raise ValueError("owner_id is required for personal scope")
    if scope == "team" and not team_id:
        raise ValueError("team_id is required for team scope")


def _can_edit_task(
    task: Task,
    actor_id: Optional[str],
    actor_team_id: Optional[str],
    actor_role: Optional[str],
    actor_teams: Optional[List[str]],
) -> bool:
    # 1. Personal Scope: SACRED - Only owner can edit
    if task.visibility_scope == "personal":
        return actor_id is not None and actor_id == task.owner_id

    # 2. Assignee Cross-Team Rule: If you are assigned, you can edit
    # Parse assignees JSON string to check if actor is in it
    if actor_id and task.assignees:
        try:
            assignees_list = json.loads(task.assignees)
            # Check if actor_id is in the list of assignees (assuming list of objects with 'id')
            for assignee in assignees_list:
                if isinstance(assignee, dict) and assignee.get("id") == actor_id:
                    return True
        except (json.JSONDecodeError, TypeError):
            pass

    # 3. Supervisor: Global Read-Only
    if actor_role == "supervisor":
        return False

    # 4. Admin: Global Editor (except Personal)
    if actor_role == "admin":
        return True
    
    # 5. General Scope: Admin and Gerente Only
    if task.visibility_scope == "general":
        return actor_role == "gerente"

    # 6. Team Scope: Admin (covered above) OR Team Member (User/Gerente)
    if task.visibility_scope == "team":
        # Check if user belongs to the task's team
        if actor_teams and task.team_id in actor_teams:
            return True
        # Legacy/Fallback: Check if current specific team context matches
        return actor_team_id is not None and actor_team_id == task.team_id

    # Default deny
    return False


def _is_lock_active(task: Task, now: datetime, lock_minutes: int = 15) -> bool:
    if not task.edit_lock_at or not task.edit_lock_user_id:
        return False
    return (now - task.edit_lock_at) < timedelta(minutes=lock_minutes)


# =============================================================================
# CALENDAR EVENT CRUD
# =============================================================================

async def get_events(
    db: AsyncSession,
    company_id: int,
    start: Optional[str] = None,
    end: Optional[str] = None
) -> List[CalendarEvent]:
    """Get all calendar events, optionally filtered by date range."""
    query = select(CalendarEvent).where(
        cast(Any, CalendarEvent.company_id) == company_id
    ).order_by(cast(Any, CalendarEvent.start_date))
    
    if start:
        query = query.where(cast(Any, CalendarEvent.start_date) >= start)
    if end:
        query = query.where(cast(Any, CalendarEvent.end_date) <= end)
    
    result = await db.execute(query)
    return list(result.scalars().all())


async def get_event_by_id(db: AsyncSession, event_id: int, company_id: int) -> Optional[CalendarEvent]:
    """Get a single calendar event by ID."""
    result = await db.execute(select(CalendarEvent).where(
        cast(Any, CalendarEvent.id) == event_id,
        cast(Any, CalendarEvent.company_id) == company_id,
    ))
    return result.scalar_one_or_none()


async def create_event(db: AsyncSession, company_id: int, event_data: CalendarEventCreate) -> CalendarEvent:
    """Create a new calendar event."""
    payload = event_data.model_dump()
    start_date = payload.get("start_date")
    end_date = payload.get("end_date")
    if start_date and end_date and end_date <= start_date:
        payload["end_date"] = start_date + timedelta(hours=1)
    event = CalendarEvent(company_id=company_id, **payload)
    db.add(event)
    await db.flush()
    await db.refresh(event)
    return event


async def update_event(
    db: AsyncSession,
    event_id: int,
    company_id: int,
    event_data: CalendarEventUpdate
) -> Optional[CalendarEvent]:
    """Update an existing calendar event."""
    event = await get_event_by_id(db, event_id, company_id)
    if not event:
        return None
    
    update_data = event_data.model_dump(exclude_unset=True)
    new_start = update_data.get("start_date", event.start_date)
    new_end = update_data.get("end_date", event.end_date)
    if new_start and new_end and new_end <= new_start:
        update_data["end_date"] = new_start + timedelta(hours=1)
    for field, value in update_data.items():
        setattr(event, field, value)
    
    event.updated_at = utcnow()
    await db.flush()
    await db.refresh(event)
    return event


async def delete_event(db: AsyncSession, event_id: int, company_id: int) -> bool:
    """Delete a calendar event by ID."""
    event = await get_event_by_id(db, event_id, company_id)
    if not event:
        return False
    
    await db.delete(event)
    await db.flush()
    return True


# =============================================================================
# BOARD COLUMN CRUD
# =============================================================================

async def get_columns(db: AsyncSession, company_id: int) -> List[BoardColumn]:
    """Get all columns ordered by order field."""
    result = await db.execute(select(BoardColumn).where(
        cast(Any, BoardColumn.company_id) == company_id
    ).order_by(cast(Any, BoardColumn.order)))
    return list(result.scalars().all())


async def create_column(db: AsyncSession, company_id: int, column_data: BoardColumnCreate) -> BoardColumn:
    """Create a new column."""
    column = BoardColumn(company_id=company_id, **column_data.model_dump())
    db.add(column)
    await db.flush()
    await db.refresh(column)
    return column


async def update_column(
    db: AsyncSession,
    column_id: str,
    company_id: int,
    column_data: BoardColumnUpdate
) -> Optional[BoardColumn]:
    """Update an existing column."""
    result = await db.execute(select(BoardColumn).where(
        cast(Any, BoardColumn.id) == column_id,
        cast(Any, BoardColumn.company_id) == company_id,
    ))
    column = result.scalar_one_or_none()
    
    if not column:
        return None
    
    update_data = column_data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(column, field, value)
    
    column.updated_at = utcnow()
    await db.flush()
    await db.refresh(column)
    return column


async def delete_column(db: AsyncSession, column_id: str, company_id: int) -> bool:
    """Delete a column."""
    result = await db.execute(select(BoardColumn).where(
        cast(Any, BoardColumn.id) == column_id,
        cast(Any, BoardColumn.company_id) == company_id,
    ))
    column = result.scalar_one_or_none()
    
    if not column:
        return False
    
    await db.delete(column)
    await db.flush()
    return True


# =============================================================================
# CLEANUP: DELETE OLD COMPLETED TASKS (7+ DAYS)
# =============================================================================

async def cleanup_old_completed_tasks(db: AsyncSession, company_id: int, days: int = 7) -> int:
    """Delete tasks that have been completed for more than N days.
    
    Args:
        db: Database session
        days: Number of days after which completed tasks are deleted (default: 7)
    
    Returns:
        Number of deleted tasks
    """
    cutoff_date = utcnow() - timedelta(days=days)
    
    # Find tasks completed more than N days ago
    result = await db.execute(
        select(Task).where(
            cast(Any, Task.company_id) == company_id,
            cast(Any, Task.status) == "done",
            cast(Any, Task.completed_at).is_not(None),
            cast(Any, Task.completed_at) < cutoff_date,
        )
    )
    old_tasks = result.scalars().all()
    
    deleted_count = 0
    for task in old_tasks:
        await db.delete(task)
        deleted_count += 1
    
    if deleted_count > 0:
        await db.flush()
    
    return deleted_count
