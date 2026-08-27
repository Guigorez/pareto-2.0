"""
Task and Calendar Event Router
===============================
FastAPI endpoints for task and calendar event CRUD operations.
"""

from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session
from app.core.time import utcnow
from app.modules.tasks import service
from app.modules.tasks.schemas import (
    BoardColumnCreate,
    BoardColumnResponse,
    BoardColumnUpdate,
    CalendarEventCreate,
    CalendarEventResponse,
    CalendarEventUpdate,
    TaskCreate,
    TaskUpdate,
)

router = APIRouter()


# =============================================================================
# TASK ENDPOINTS
# =============================================================================

@router.get("/tasks")
async def list_tasks(
    request: Request,
    status: Optional[str] = Query(None, description="Filter by status"),
    due_date: Optional[str] = Query(None, description="Filter by due date (YYYY-MM-DD)"),
    scope: Optional[str] = Query(None, description="Scope: general, team, personal"),
    owner_id: Optional[str] = Query(None, description="Owner ID (personal scope)"),
    team_id: Optional[str] = Query(None, description="Team ID (team scope)"),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_team_id: Optional[str] = Header(None, alias="X-Team-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    x_user_teams: Optional[str] = Header(None, alias="X-User-Teams"),
    db: AsyncSession = Depends(get_async_session),
):
    """Get all tasks, optionally filtered."""
    effective_owner_id = owner_id or x_user_id
    effective_team_id = team_id or x_team_id
    actor_teams = x_user_teams.split(",") if x_user_teams else None
    tasks = await service.get_tasks(
        db,
        request.state.company["id"],
        status=status,
        due_date=due_date,
        scope=scope,
        owner_id=effective_owner_id,
        team_id=effective_team_id,
        actor_role=x_user_role,
        actor_teams=actor_teams,
    )
    return [service.task_to_response(t) for t in tasks]


@router.get("/tasks/{task_id}")
async def get_task(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """Get a specific task by ID."""
    task = await service.get_task_by_id(db, task_id, request.state.company["id"])
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return service.task_to_response(task)


@router.post("/tasks", status_code=201)
async def create_task(
    request: Request,
    task_data: TaskCreate,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    x_user_teams: Optional[str] = Header(None, alias="X-User-Teams"),
    db: AsyncSession = Depends(get_async_session)
):
    """Create a new task."""
    try:
        actor_teams = x_user_teams.split(",") if x_user_teams else None
        task = await service.create_task(
            db,
            request.state.company["id"],
            task_data,
            actor_id=x_user_id,
            actor_role=x_user_role,
            actor_teams=actor_teams,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return service.task_to_response(task)


@router.put("/tasks/{task_id}")
async def update_task(
    task_id: int,
    request: Request,
    task_data: TaskUpdate,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_team_id: Optional[str] = Header(None, alias="X-Team-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    x_user_teams: Optional[str] = Header(None, alias="X-User-Teams"),
    db: AsyncSession = Depends(get_async_session),
):
    """Update an existing task."""
    try:
        actor_teams = x_user_teams.split(",") if x_user_teams else None
        task = await service.update_task(
            db,
            task_id,
            request.state.company["id"],
            task_data,
            actor_id=x_user_id,
            actor_team_id=x_team_id,
            actor_role=x_user_role,
            actor_teams=actor_teams,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return service.task_to_response(task)


@router.post("/tasks/{task_id}/lock")
async def lock_task(
    task_id: int,
    request: Request,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_team_id: Optional[str] = Header(None, alias="X-Team-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    x_user_teams: Optional[str] = Header(None, alias="X-User-Teams"),
    db: AsyncSession = Depends(get_async_session),
):
    """Lock a task for editing by current user."""
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-Id header required")
    try:
        actor_teams = x_user_teams.split(",") if x_user_teams else None
        task = await service.update_task(
            db,
            task_id,
            request.state.company["id"],
            TaskUpdate(edit_lock_user_id=x_user_id, edit_lock_at=utcnow()),
            actor_id=x_user_id,
            actor_team_id=x_team_id,
            actor_role=x_user_role,
            actor_teams=actor_teams,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return service.task_to_response(task)


@router.post("/tasks/{task_id}/unlock")
async def unlock_task(
    task_id: int,
    request: Request,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_team_id: Optional[str] = Header(None, alias="X-Team-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    x_user_teams: Optional[str] = Header(None, alias="X-User-Teams"),
    db: AsyncSession = Depends(get_async_session),
):
    """Unlock a task if current user holds the lock."""
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-Id header required")
    task = await service.get_task_by_id(db, task_id, request.state.company["id"])
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    if task.edit_lock_user_id != x_user_id:
        raise HTTPException(status_code=403, detail="Not lock owner")
    task.edit_lock_user_id = None
    task.edit_lock_at = None
    await db.flush()
    await db.refresh(task)
    return service.task_to_response(task)


@router.delete("/tasks/{task_id}", status_code=204)
async def delete_task(
    task_id: int,
    request: Request,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_team_id: Optional[str] = Header(None, alias="X-Team-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    x_user_teams: Optional[str] = Header(None, alias="X-User-Teams"),
    db: AsyncSession = Depends(get_async_session),
):
    """Delete a task."""
    try:
        actor_teams = x_user_teams.split(",") if x_user_teams else None
        deleted = await service.delete_task(
            db,
            task_id,
            request.state.company["id"],
            actor_id=x_user_id,
            actor_team_id=x_team_id,
            actor_role=x_user_role,
            actor_teams=actor_teams,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    if not deleted:
        raise HTTPException(status_code=404, detail="Task not found")
    return None


# =============================================================================
# CALENDAR EVENT ENDPOINTS
# =============================================================================

@router.get("/events", response_model=List[CalendarEventResponse])
async def list_events(
    request: Request,
    start: Optional[str] = Query(None, description="Start date filter"),
    end: Optional[str] = Query(None, description="End date filter"),
    db: AsyncSession = Depends(get_async_session)
):
    """Get all calendar events, optionally filtered by date range."""
    events = await service.get_events(db, request.state.company["id"], start=start, end=end)
    return events


@router.get("/events/{event_id}", response_model=CalendarEventResponse)
async def get_event(
    event_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """Get a specific calendar event by ID."""
    event = await service.get_event_by_id(db, event_id, request.state.company["id"])
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    return event


@router.post("/events", response_model=CalendarEventResponse, status_code=201)
async def create_event(
    request: Request,
    event_data: CalendarEventCreate,
    db: AsyncSession = Depends(get_async_session)
):
    """Create a new calendar event."""
    event = await service.create_event(db, request.state.company["id"], event_data)
    return event


@router.put("/events/{event_id}", response_model=CalendarEventResponse)
async def update_event(
    event_id: int,
    request: Request,
    event_data: CalendarEventUpdate,
    db: AsyncSession = Depends(get_async_session)
):
    """Update an existing calendar event."""
    event = await service.update_event(db, event_id, request.state.company["id"], event_data)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    return event


@router.delete("/events/{event_id}", status_code=204)
async def delete_event(
    event_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """Delete a calendar event."""
    deleted = await service.delete_event(db, event_id, request.state.company["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="Event not found")
    return None


# =============================================================================
# BOARD COLUMN ENDPOINTS
# =============================================================================

@router.get("/columns", response_model=List[BoardColumnResponse])
async def list_columns(
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """Get all board columns (seeds defaults if empty)."""
    return await service.get_columns(db, request.state.company["id"])


@router.post("/columns", response_model=BoardColumnResponse, status_code=201)
async def create_column(
    request: Request,
    column_data: BoardColumnCreate,
    db: AsyncSession = Depends(get_async_session)
):
    """Create a new column."""
    return await service.create_column(db, request.state.company["id"], column_data)


@router.put("/columns/{column_id}", response_model=BoardColumnResponse)
async def update_column(
    column_id: str,
    request: Request,
    column_data: BoardColumnUpdate,
    db: AsyncSession = Depends(get_async_session)
):
    """Update a column."""
    column = await service.update_column(db, column_id, request.state.company["id"], column_data)
    if not column:
        raise HTTPException(status_code=404, detail="Column not found")
    return column


@router.delete("/columns/{column_id}", status_code=204)
async def delete_column(
    column_id: str,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """Delete a column."""
    deleted = await service.delete_column(db, column_id, request.state.company["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="Column not found")
    return None

