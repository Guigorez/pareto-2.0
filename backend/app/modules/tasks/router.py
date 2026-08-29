"""
Task and Calendar Event Router
===============================
FastAPI endpoints for task and calendar event CRUD operations.
"""

from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import (
    get_tenant_db as get_async_session,
    resolve_task_actor,
)
from app.core.time import utcnow
from app.modules.tasks import service
from app.modules.tasks.schemas import (
    BoardCreate,
    BoardResponse,
    BoardColumnCreate,
    BoardColumnResponse,
    BoardColumnUpdate,
    CalendarEventCreate,
    CalendarEventResponse,
    CalendarEventUpdate,
    TaskCreate,
    TaskTagCreate,
    TaskTagResponse,
    TaskUpdate,
    UserSchema,
)

router = APIRouter()


# =============================================================================
# BOARD ENDPOINTS
# =============================================================================

@router.get("/boards", response_model=List[BoardResponse])
async def list_boards(
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """List boards available in the current company."""
    await resolve_task_actor(request, db)
    return await service.get_boards(db, request.state.company["id"])


@router.post("/boards", response_model=BoardResponse, status_code=201)
async def create_board(
    request: Request,
    board_data: BoardCreate,
    db: AsyncSession = Depends(get_async_session),
):
    """Create a new task board."""
    actor = await resolve_task_actor(request, db)
    try:
        return await service.create_board(
            db,
            request.state.company["id"],
            board_data,
            actor_role=actor["role"],
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


def _assert_team_access(actor: dict, team_id: Optional[str]) -> None:
    """Reject direct access to a team outside the authenticated membership."""
    is_admin = actor["is_superuser"] or actor["role"] == "admin"
    if team_id and not is_admin and team_id not in actor["team_ids"]:
        raise HTTPException(status_code=403, detail="Usuário não pertence à equipe informada.")


# =============================================================================
# TASK ENDPOINTS
# =============================================================================

@router.get("/supervisors", response_model=List[UserSchema])
async def list_supervisors(
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """List supervisors available for optional task oversight."""
    await resolve_task_actor(request, db)
    return await service.get_supervisors(db, request.state.company["id"])


@router.get("/tags", response_model=List[TaskTagResponse])
async def list_task_tags(
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """List label definitions available in the active company."""
    await resolve_task_actor(request, db)
    return await service.get_task_tags(db, request.state.company["id"])


@router.post("/tags", response_model=TaskTagResponse, status_code=201)
async def create_task_tag(
    request: Request,
    tag_data: TaskTagCreate,
    db: AsyncSession = Depends(get_async_session),
):
    """Create a colored label for the active company."""
    actor = await resolve_task_actor(request, db)
    try:
        return await service.create_task_tag(
            db,
            request.state.company["id"],
            tag_data,
            actor_role=actor["role"],
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

@router.get("/tasks")
async def list_tasks(
    request: Request,
    status: Optional[str] = Query(None, description="Filter by status"),
    due_date: Optional[str] = Query(None, description="Filter by due date (YYYY-MM-DD)"),
    scope: Optional[str] = Query(None, description="Scope: general, team, private"),
    owner_id: Optional[str] = Query(None, description="Legacy owner filter; private scope is always current user"),
    team_id: Optional[str] = Query(None, description="Team ID (team scope)"),
    db: AsyncSession = Depends(get_async_session),
):
    """Get all tasks, optionally filtered."""
    actor = await resolve_task_actor(request, db)
    if scope == "team":
        _assert_team_access(actor, team_id)

    # Never allow a caller to select another user's private tasks.  The query
    # parameter is retained only for backward-compatible URL shapes.
    effective_owner_id = actor["id"] if scope in {None, "personal", "private"} else None
    tasks = await service.get_tasks(
        db,
        request.state.company["id"],
        status=status,
        due_date=due_date,
        scope=scope,
        owner_id=effective_owner_id,
        team_id=team_id,
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_id=actor["id"],
        actor_is_superuser=actor["is_superuser"] or actor["role"] == "admin",
    )
    return [service.task_to_response(t) for t in tasks]


@router.get("/tasks/{task_id}")
async def get_task(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """Get a specific task by ID."""
    actor = await resolve_task_actor(request, db)
    task = await service.get_task_by_id(db, task_id, request.state.company["id"])
    if not task or not service.can_view_task(
        task,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=actor["is_superuser"],
    ):
        raise HTTPException(status_code=404, detail="Task not found")
    return service.task_to_response(task)


@router.post("/tasks", status_code=201)
async def create_task(
    request: Request,
    task_data: TaskCreate,
    db: AsyncSession = Depends(get_async_session)
):
    """Create a new task."""
    actor = await resolve_task_actor(request, db)
    try:
        task = await service.create_task(
            db,
            request.state.company["id"],
            task_data,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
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
    db: AsyncSession = Depends(get_async_session),
):
    """Update an existing task."""
    actor = await resolve_task_actor(request, db)
    try:
        task = await service.update_task(
            db,
            task_id,
            request.state.company["id"],
            task_data,
            actor_id=actor["id"],
            actor_team_id=None,
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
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
    db: AsyncSession = Depends(get_async_session),
):
    """Lock a task for editing by current user."""
    actor = await resolve_task_actor(request, db)
    try:
        task = await service.update_task(
            db,
            task_id,
            request.state.company["id"],
            TaskUpdate(edit_lock_user_id=actor["id"], edit_lock_at=utcnow()),
            actor_id=actor["id"],
            actor_team_id=None,
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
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
    db: AsyncSession = Depends(get_async_session),
):
    """Unlock a task if current user holds the lock."""
    actor = await resolve_task_actor(request, db)
    task = await service.get_task_by_id(db, task_id, request.state.company["id"])
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    if task.edit_lock_user_id != actor["id"]:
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
    db: AsyncSession = Depends(get_async_session),
):
    """Delete a task."""
    actor = await resolve_task_actor(request, db)
    try:
        deleted = await service.delete_task(
            db,
            task_id,
            request.state.company["id"],
            actor_id=actor["id"],
            actor_team_id=None,
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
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

