"""
Task and Calendar Event Router
===============================
FastAPI endpoints for task and calendar event CRUD operations.
"""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_async_session
from app.modules.tasks import service
from app.modules.tasks.schemas import (
    TaskCreate, TaskUpdate, TaskResponse,
    TaskCreate, TaskUpdate, TaskResponse,
    CalendarEventCreate, CalendarEventUpdate, CalendarEventResponse,
    BoardColumnCreate, BoardColumnUpdate, BoardColumnResponse
)

router = APIRouter()


# =============================================================================
# TASK ENDPOINTS
# =============================================================================

@router.get("/tasks")
async def list_tasks(
    status: Optional[str] = Query(None, description="Filter by status"),
    due_date: Optional[str] = Query(None, description="Filter by due date (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_async_session)
):
    """Get all tasks, optionally filtered."""
    tasks = await service.get_tasks(db, status=status, due_date=due_date)
    return [service.task_to_response(t) for t in tasks]


@router.get("/tasks/{task_id}")
async def get_task(
    task_id: int,
    db: AsyncSession = Depends(get_async_session)
):
    """Get a specific task by ID."""
    task = await service.get_task_by_id(db, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return service.task_to_response(task)


@router.post("/tasks", status_code=201)
async def create_task(
    task_data: TaskCreate,
    db: AsyncSession = Depends(get_async_session)
):
    """Create a new task."""
    task = await service.create_task(db, task_data)
    return service.task_to_response(task)


@router.put("/tasks/{task_id}")
async def update_task(
    task_id: int,
    task_data: TaskUpdate,
    db: AsyncSession = Depends(get_async_session)
):
    """Update an existing task."""
    task = await service.update_task(db, task_id, task_data)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return service.task_to_response(task)


@router.delete("/tasks/{task_id}", status_code=204)
async def delete_task(
    task_id: int,
    db: AsyncSession = Depends(get_async_session)
):
    """Delete a task."""
    deleted = await service.delete_task(db, task_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Task not found")
    return None


# =============================================================================
# CALENDAR EVENT ENDPOINTS
# =============================================================================

@router.get("/events", response_model=List[CalendarEventResponse])
async def list_events(
    start: Optional[str] = Query(None, description="Start date filter"),
    end: Optional[str] = Query(None, description="End date filter"),
    db: AsyncSession = Depends(get_async_session)
):
    """Get all calendar events, optionally filtered by date range."""
    events = await service.get_events(db, start=start, end=end)
    return events


@router.get("/events/{event_id}", response_model=CalendarEventResponse)
async def get_event(
    event_id: int,
    db: AsyncSession = Depends(get_async_session)
):
    """Get a specific calendar event by ID."""
    event = await service.get_event_by_id(db, event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    return event


@router.post("/events", response_model=CalendarEventResponse, status_code=201)
async def create_event(
    event_data: CalendarEventCreate,
    db: AsyncSession = Depends(get_async_session)
):
    """Create a new calendar event."""
    event = await service.create_event(db, event_data)
    return event


@router.put("/events/{event_id}", response_model=CalendarEventResponse)
async def update_event(
    event_id: int,
    event_data: CalendarEventUpdate,
    db: AsyncSession = Depends(get_async_session)
):
    """Update an existing calendar event."""
    event = await service.update_event(db, event_id, event_data)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    return event


@router.delete("/events/{event_id}", status_code=204)
async def delete_event(
    event_id: int,
    db: AsyncSession = Depends(get_async_session)
):
    """Delete a calendar event."""
    deleted = await service.delete_event(db, event_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Event not found")
    return None


# =============================================================================
# BOARD COLUMN ENDPOINTS
# =============================================================================

@router.get("/columns", response_model=List[BoardColumnResponse])
async def list_columns(
    db: AsyncSession = Depends(get_async_session)
):
    """Get all board columns (seeds defaults if empty)."""
    return await service.get_columns(db)


@router.post("/columns", response_model=BoardColumnResponse, status_code=201)
async def create_column(
    column_data: BoardColumnCreate,
    db: AsyncSession = Depends(get_async_session)
):
    """Create a new column."""
    return await service.create_column(db, column_data)


@router.put("/columns/{column_id}", response_model=BoardColumnResponse)
async def update_column(
    column_id: str,
    column_data: BoardColumnUpdate,
    db: AsyncSession = Depends(get_async_session)
):
    """Update a column."""
    column = await service.update_column(db, column_id, column_data)
    if not column:
        raise HTTPException(status_code=404, detail="Column not found")
    return column


@router.delete("/columns/{column_id}", status_code=204)
async def delete_column(
    column_id: str,
    db: AsyncSession = Depends(get_async_session)
):
    """Delete a column."""
    deleted = await service.delete_column(db, column_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Column not found")
    return None

