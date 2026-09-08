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
from app.modules.audit.service import audit_request_context, record_audit_event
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
    TaskChecklistItemCreate,
    TaskChecklistItemResponse,
    TaskChecklistItemUpdate,
    TaskApprovalDecision,
    TaskEvidenceRegister,
    TaskDependencyCreate,
    TaskDependencyResponse,
    TaskRedistributionSuggestionResponse,
    TaskResponse,
    TaskResponsibilitySchema,
    TaskTagCreate,
    TaskTagResponse,
    TaskUpdate,
    UserSchema,
)

router = APIRouter()


def _audit_request_context(request: Request) -> dict:
    """Return the trusted request context used by task audit events."""

    return audit_request_context(request)


def _calendar_event_audit_snapshot(event) -> dict:
    return {
        "title": event.title,
        "start_date": event.start_date,
        "end_date": event.end_date,
        "event_type": event.event_type,
        "color": event.color,
        "platform": event.platform,
    }


def _board_audit_snapshot(board) -> dict:
    return {"name": board.name, "description": board.description}


def _tag_audit_snapshot(tag) -> dict:
    return {"title": tag.title, "color": tag.color}


def _column_audit_snapshot(column) -> dict:
    return {"id": column.id, "title": column.title, "order": column.order, "color": column.color}


def _require_task_capability(actor: dict, capability: str) -> None:
    """Enforce a task-management capability at the API boundary.

    The service repeats this check when an effective-access object is passed,
    while this small guard keeps FastAPI responses consistent for every route.
    """

    # Only the explicit superuser identity bypasses the capability resolver.
    # Legacy role labels are normalized by ``resolve_task_actor`` and must not
    # silently regain unrestricted access during the migration.
    if actor.get("is_superuser"):
        return
    organization_access = actor.get("organization_access")
    if organization_access is None or not organization_access.allows(
        capability, target_scope="company"
    ):
        raise HTTPException(
            status_code=403,
            detail=f"Permissão necessária: {capability}.",
        )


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
    _require_task_capability(actor, "tasks.boards_manage")
    try:
        board = await service.create_board(
            db,
            request.state.company["id"],
            board_data,
            actor_role=actor["role"],
            organization_access=actor.get("organization_access"),
        )
        record_audit_event(
            db,
            company_id=request.state.company["id"],
            action="task.board_created",
            entity_type="task_board",
            entity_id=board.id,
            entity_label_snapshot=board.name,
            changes=_board_audit_snapshot(board),
            **_audit_request_context(request),
        )
        return board
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


def _assert_team_access(actor: dict, team_id: Optional[str]) -> None:
    """Keep team selection as a filter; shared tasks are company-visible."""
    # Team membership no longer gates read access. Private tasks are still
    # filtered by the task service and can never be selected by another user.
    return None


# =============================================================================
# TASK ENDPOINTS
# =============================================================================

@router.get("/supervisors", response_model=List[UserSchema])
async def list_supervisors(
    request: Request,
    team_id: Optional[str] = Query(None, description="Filtra a supervisão por time"),
    db: AsyncSession = Depends(get_async_session),
):
    """List supervisors available for optional task oversight."""
    await resolve_task_actor(request, db)
    return await service.get_supervisors(db, request.state.company["id"], team_id=team_id)


@router.get("/assignees", response_model=List[UserSchema])
async def list_task_assignees(
    request: Request,
    team_id: Optional[str] = Query(None, description="Filtra pessoas elegíveis pelo time"),
    db: AsyncSession = Depends(get_async_session),
):
    """List company users available for supervisory redistribution."""

    actor = await resolve_task_actor(request, db)
    access = actor.get("organization_access")
    is_admin = actor["role"] in {"admin", "administrator", "administrador"} or actor["is_superuser"]
    allowed = bool(
        is_admin
        or (
            access
            and (
                access.allows("tasks.assign", target_scope="company")
                or (
                    team_id
                    and access.allows(
                        "tasks.assign",
                        target_scope="team",
                        target_team_id=team_id,
                    )
                )
            )
        )
    )
    if not allowed:
        raise HTTPException(status_code=403, detail="Permissão de distribuição necessária.")
    return await service.get_task_assignees(
        db,
        request.state.company["id"],
        team_id=team_id,
    )


@router.get("/responsibilities", response_model=List[TaskResponsibilitySchema])
async def list_task_responsibilities(
    request: Request,
    team_id: Optional[str] = Query(None, description="Filtra responsabilidades pelo time"),
    db: AsyncSession = Depends(get_async_session),
):
    """List active operational responsibilities for task context."""

    await resolve_task_actor(request, db)
    return await service.get_task_responsibilities(
        db,
        request.state.company["id"],
        team_id=team_id,
    )


@router.get("/supervision-queue", response_model=List[TaskResponse])
async def list_supervision_queue(
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """List actionable shared work for the authenticated supervisor."""
    actor = await resolve_task_actor(request, db)
    access = actor.get("organization_access")
    if (
        actor["role"] not in {"admin", "administrator", "administrador"}
        and (access is None or not {"tasks.assign", "tasks.approve"}.intersection(access.capability_keys))
    ):
        raise HTTPException(status_code=403, detail="Permissão de supervisão necessária.")
    queue = await service.get_supervision_queue(
        db,
        request.state.company["id"],
        actor_id=actor["id"],
        actor_role=actor["role"],
        organization_access=actor.get("organization_access"),
    )
    return [service.task_to_response(task) for task in queue]


@router.get(
    "/redistribution-suggestions",
    response_model=List[TaskRedistributionSuggestionResponse],
)
async def list_redistribution_suggestions(
    request: Request,
    task_id: Optional[int] = Query(None, gt=0),
    team_id: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_async_session),
):
    """Return workload-ranked candidates without changing any assignment."""

    actor = await resolve_task_actor(request, db)
    access = actor.get("organization_access")
    can_assign_shared_work = bool(
        access
        and any(
            grant.key == "tasks.assign" and grant.scope in {"company", "team", "global"}
            for grant in access.grants
        )
    )
    if not actor["is_superuser"] and not can_assign_shared_work:
        raise HTTPException(status_code=403, detail="Permissão de distribuição necessária.")
    suggestions = await service.get_redistribution_suggestions(
        db,
        request.state.company["id"],
        actor_id=actor["id"],
        actor_role=actor["role"],
        organization_access=access,
        task_id=task_id,
        team_id=team_id,
        limit=limit,
    )
    return suggestions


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
    _require_task_capability(actor, "tasks.tags_manage")
    try:
        tag = await service.create_task_tag(
            db,
            request.state.company["id"],
            tag_data,
            actor_role=actor["role"],
            organization_access=actor.get("organization_access"),
        )
        record_audit_event(
            db,
            company_id=request.state.company["id"],
            action="task.tag_created",
            entity_type="task_tag",
            entity_id=tag.id,
            entity_label_snapshot=tag.title,
            changes=_tag_audit_snapshot(tag),
            **_audit_request_context(request),
        )
        return tag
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
        organization_access=actor.get("organization_access"),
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
        organization_access=actor.get("organization_access"),
    ):
        raise HTTPException(status_code=404, detail="Task not found")
    return service.task_to_response(task)


@router.post("/tasks/{task_id}/review", response_model=TaskResponse)
async def submit_task_review(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Submit a task for supervisory review without changing its Kanban lane."""
    actor = await resolve_task_actor(request, db)
    existing = await service.get_task_by_id(db, task_id, request.state.company["id"])
    if not existing or not service.can_view_task(
        existing,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=actor["is_superuser"],
        organization_access=actor.get("organization_access"),
    ):
        raise HTTPException(status_code=404, detail="Task not found")
    try:
        task = await service.submit_task_for_review(
            db,
            task_id,
            request.state.company["id"],
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            actor_is_superuser=actor.get("is_superuser", False),
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.review_requested",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes={"approval_state": task.approval_state},
        **_audit_request_context(request),
    )
    return service.task_to_response(task)




@router.post("/tasks/{task_id}/evidence", response_model=TaskResponse)
async def register_task_evidence(
    task_id: int,
    payload: TaskEvidenceRegister,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Register proof/evidence for an external task."""
    actor = await resolve_task_actor(request, db)
    existing = await service.get_task_by_id(db, task_id, request.state.company["id"])
    if not existing or not service.can_view_task(
        existing,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=actor["is_superuser"],
        organization_access=actor.get("organization_access"),
    ):
        raise HTTPException(status_code=404, detail="Task not found")
    try:
        task = await service.register_task_evidence(
            db,
            task_id,
            request.state.company["id"],
            evidence_text=payload.evidence_text,
            evidence_url=payload.evidence_url,
            evidence_protocol=payload.evidence_protocol,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.evidence_registered",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes={
            "evidence_text": payload.evidence_text,
            "evidence_url": payload.evidence_url,
            "evidence_protocol": payload.evidence_protocol,
        },
        **_audit_request_context(request),
    )
    return service.task_to_response(task)

@router.post("/tasks/{task_id}/approval", response_model=TaskResponse)
async def decide_task_approval(
    task_id: int,
    decision: TaskApprovalDecision,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Approve, request changes or reopen a task through supervisory authority."""
    actor = await resolve_task_actor(request, db)
    existing = await service.get_task_by_id(db, task_id, request.state.company["id"])
    if not existing or not service.can_view_task(
        existing,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=actor["is_superuser"],
        organization_access=actor.get("organization_access"),
    ):
        raise HTTPException(status_code=404, detail="Task not found")
    try:
        task = await service.decide_task_approval(
            db,
            task_id,
            request.state.company["id"],
            decision.decision,
            decision.reason,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_is_superuser=actor.get("is_superuser", False),
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.approval_decided",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes={
            "decision": decision.decision,
            "approval_state": task.approval_state,
            "reason": decision.reason,
        },
        **_audit_request_context(request),
    )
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
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.created",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes={"status": task.status, "priority": task.priority},
        metadata={"visibility_scope": task.visibility_scope},
        **_audit_request_context(request),
    )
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
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    except service.TaskVersionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except service.TaskWorkflowConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.updated",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes=task_data.model_dump(exclude_unset=True),
        **_audit_request_context(request),
    )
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
            organization_access=actor.get("organization_access"),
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
    """Archive a task while preserving its history."""
    actor = await resolve_task_actor(request, db)
    task = await service.get_task_by_id(db, task_id, request.state.company["id"])
    task_title = task.title if task else None
    task_status = task.status if task else None
    task_priority = task.priority if task else None
    try:
        deleted = await service.delete_task(
            db,
            task_id,
            request.state.company["id"],
            actor_id=actor["id"],
            actor_team_id=None,
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    if not deleted:
        raise HTTPException(status_code=404, detail="Task not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.archived",
        entity_type="task",
        entity_id=task_id,
        entity_label_snapshot=task_title,
        changes={
            "status": task_status,
            "priority": task_priority,
        },
        **_audit_request_context(request),
    )
    return None


@router.post("/tasks/{task_id}/restore")
async def restore_task(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Restore an archived task for the current actor."""
    actor = await resolve_task_actor(request, db)
    try:
        task = await service.restore_task(
            db,
            task_id,
            request.state.company["id"],
            actor_id=actor["id"],
            actor_team_id=None,
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    if not task:
        raise HTTPException(status_code=404, detail="Archived task not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.restored",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes={"archived_at": None},
        **_audit_request_context(request),
    )
    return service.task_to_response(task)


@router.get("/tasks/{task_id}/checklist", response_model=List[TaskChecklistItemResponse])
async def list_task_checklist(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """List the normalized completion criteria for a visible task."""

    actor = await resolve_task_actor(request, db)
    task = await service.get_task_by_id(db, task_id, request.state.company["id"])
    if not task or not service.can_view_task(
        task,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=actor["is_superuser"],
        organization_access=actor.get("organization_access"),
    ):
        raise HTTPException(status_code=404, detail="Task not found")
    return await service.get_task_checklist(db, request.state.company["id"], task_id) or []


@router.post(
    "/tasks/{task_id}/checklist",
    response_model=TaskChecklistItemResponse,
    status_code=201,
)
async def add_task_checklist_item(
    task_id: int,
    item_data: TaskChecklistItemCreate,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Add a checklist criterion to a task."""

    actor = await resolve_task_actor(request, db)
    try:
        item = await service.create_task_checklist_item(
            db,
            request.state.company["id"],
            task_id,
            item_data,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    except service.TaskVersionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except service.TaskWorkflowConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not item:
        raise HTTPException(status_code=404, detail="Task not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.checklist_item_added",
        entity_type="task_checklist_item",
        entity_id=item.id,
        entity_label_snapshot=item.title,
        changes={"task_id": task_id, "required": item.required},
        **_audit_request_context(request),
    )
    return item


@router.patch("/tasks/{task_id}/checklist/{item_id}", response_model=TaskChecklistItemResponse)
async def edit_task_checklist_item(
    task_id: int,
    item_id: int,
    item_data: TaskChecklistItemUpdate,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Edit or complete one task checklist criterion."""

    actor = await resolve_task_actor(request, db)
    try:
        item = await service.update_task_checklist_item(
            db,
            request.state.company["id"],
            task_id,
            item_id,
            item_data,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    except service.TaskVersionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except service.TaskWorkflowConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not item:
        raise HTTPException(status_code=404, detail="Checklist item not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.checklist_item_updated",
        entity_type="task_checklist_item",
        entity_id=item.id,
        entity_label_snapshot=item.title,
        changes=item_data.model_dump(exclude_unset=True),
        **_audit_request_context(request),
    )
    return item


@router.delete("/tasks/{task_id}/checklist/{item_id}", status_code=204)
async def remove_task_checklist_item(
    task_id: int,
    item_id: int,
    request: Request,
    expected_version: Optional[int] = Query(None, ge=1),
    db: AsyncSession = Depends(get_async_session),
):
    """Remove one checklist criterion without deleting the task."""

    actor = await resolve_task_actor(request, db)
    try:
        removed = await service.delete_task_checklist_item(
            db,
            request.state.company["id"],
            task_id,
            item_id,
            expected_version=expected_version,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    except service.TaskVersionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except service.TaskWorkflowConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    if not removed:
        raise HTTPException(status_code=404, detail="Checklist item not found")
    return None


@router.get("/tasks/{task_id}/dependencies", response_model=List[TaskDependencyResponse])
async def list_task_dependencies(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """List persisted prerequisites for a visible task."""

    actor = await resolve_task_actor(request, db)
    task = await service.get_task_by_id(db, task_id, request.state.company["id"])
    if not task or not service.can_view_task(
        task,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=actor["is_superuser"],
        organization_access=actor.get("organization_access"),
    ):
        raise HTTPException(status_code=404, detail="Task not found")
    pairs = await service.get_task_dependencies(db, request.state.company["id"], task_id) or []
    return [
        dependency
        for dependency, prerequisite in pairs
        if service.can_view_task(
            prerequisite,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            actor_is_superuser=actor["is_superuser"],
            organization_access=actor.get("organization_access"),
        )
    ]


@router.post(
    "/tasks/{task_id}/dependencies",
    response_model=TaskDependencyResponse,
    status_code=201,
)
async def add_task_dependency(
    task_id: int,
    dependency_data: TaskDependencyCreate,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    """Declare a prerequisite task that blocks completion."""

    actor = await resolve_task_actor(request, db)
    try:
        dependency = await service.create_task_dependency(
            db,
            request.state.company["id"],
            task_id,
            dependency_data,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    except service.TaskVersionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except service.TaskWorkflowConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not dependency:
        raise HTTPException(status_code=404, detail="Task not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.dependency_added",
        entity_type="task_dependency",
        entity_id=dependency.id,
        entity_label_snapshot=str(dependency.depends_on_task_id),
        changes={"task_id": task_id, "depends_on_task_id": dependency.depends_on_task_id},
        **_audit_request_context(request),
    )
    return dependency


@router.delete("/tasks/{task_id}/dependencies/{dependency_id}", status_code=204)
async def remove_task_dependency(
    task_id: int,
    dependency_id: int,
    request: Request,
    expected_version: Optional[int] = Query(None, ge=1),
    db: AsyncSession = Depends(get_async_session),
):
    """Remove a prerequisite relationship."""

    actor = await resolve_task_actor(request, db)
    try:
        removed = await service.delete_task_dependency(
            db,
            request.state.company["id"],
            task_id,
            dependency_id,
            expected_version=expected_version,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    except service.TaskVersionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except service.TaskWorkflowConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    if not removed:
        raise HTTPException(status_code=404, detail="Dependency not found")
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
    actor = await resolve_task_actor(request, db)
    _require_task_capability(actor, "tasks.calendar_manage")
    event = await service.create_event(
        db,
        request.state.company["id"],
        event_data,
        organization_access=actor.get("organization_access"),
    )
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.calendar_event_created",
        entity_type="calendar_event",
        entity_id=event.id,
        entity_label_snapshot=event.title,
        changes=_calendar_event_audit_snapshot(event),
        **_audit_request_context(request),
    )
    return event


@router.put("/events/{event_id}", response_model=CalendarEventResponse)
async def update_event(
    event_id: int,
    request: Request,
    event_data: CalendarEventUpdate,
    db: AsyncSession = Depends(get_async_session)
):
    """Update an existing calendar event."""
    actor = await resolve_task_actor(request, db)
    _require_task_capability(actor, "tasks.calendar_manage")
    existing = await service.get_event_by_id(db, event_id, request.state.company["id"])
    if not existing:
        raise HTTPException(status_code=404, detail="Event not found")
    before = _calendar_event_audit_snapshot(existing)
    event = await service.update_event(
        db,
        event_id,
        request.state.company["id"],
        event_data,
        organization_access=actor.get("organization_access"),
    )
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.calendar_event_updated",
        entity_type="calendar_event",
        entity_id=event.id,
        entity_label_snapshot=event.title,
        changes={
            "before": before,
            "requested": event_data.model_dump(exclude_unset=True),
            "after": _calendar_event_audit_snapshot(event),
        },
        **_audit_request_context(request),
    )
    return event


@router.delete("/events/{event_id}", status_code=204)
async def delete_event(
    event_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """Delete a calendar event."""
    actor = await resolve_task_actor(request, db)
    _require_task_capability(actor, "tasks.calendar_manage")
    event = await service.get_event_by_id(db, event_id, request.state.company["id"])
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    snapshot = _calendar_event_audit_snapshot(event)
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.calendar_event_deleted",
        entity_type="calendar_event",
        entity_id=event_id,
        entity_label_snapshot=event.title,
        changes=snapshot,
        **_audit_request_context(request),
    )
    deleted = await service.delete_event(
        db,
        event_id,
        request.state.company["id"],
        organization_access=actor.get("organization_access"),
    )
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
    actor = await resolve_task_actor(request, db)
    _require_task_capability(actor, "tasks.columns_manage")
    column = await service.create_column(
        db,
        request.state.company["id"],
        column_data,
        organization_access=actor.get("organization_access"),
    )
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.board_column_created",
        entity_type="board_column",
        entity_id=column.id,
        entity_label_snapshot=column.title,
        changes=_column_audit_snapshot(column),
        **_audit_request_context(request),
    )
    return column


@router.put("/columns/{column_id}", response_model=BoardColumnResponse)
async def update_column(
    column_id: str,
    request: Request,
    column_data: BoardColumnUpdate,
    db: AsyncSession = Depends(get_async_session)
):
    """Update a column."""
    actor = await resolve_task_actor(request, db)
    _require_task_capability(actor, "tasks.columns_manage")
    columns = await service.get_columns(db, request.state.company["id"])
    existing = next((item for item in columns if str(item.id) == str(column_id)), None)
    if not existing:
        raise HTTPException(status_code=404, detail="Column not found")
    before = _column_audit_snapshot(existing)
    column = await service.update_column(
        db,
        column_id,
        request.state.company["id"],
        column_data,
        organization_access=actor.get("organization_access"),
    )
    if not column:
        raise HTTPException(status_code=404, detail="Column not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.board_column_updated",
        entity_type="board_column",
        entity_id=column.id,
        entity_label_snapshot=column.title,
        changes={
            "before": before,
            "requested": column_data.model_dump(exclude_unset=True),
            "after": _column_audit_snapshot(column),
        },
        **_audit_request_context(request),
    )
    return column


@router.delete("/columns/{column_id}", status_code=204)
async def delete_column(
    column_id: str,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """Delete a column."""
    actor = await resolve_task_actor(request, db)
    _require_task_capability(actor, "tasks.columns_manage")
    columns = await service.get_columns(db, request.state.company["id"])
    column = next((item for item in columns if str(item.id) == str(column_id)), None)
    if not column:
        raise HTTPException(status_code=404, detail="Column not found")
    snapshot = _column_audit_snapshot(column)
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="task.board_column_deleted",
        entity_type="board_column",
        entity_id=column_id,
        entity_label_snapshot=column.title,
        changes=snapshot,
        **_audit_request_context(request),
    )
    deleted = await service.delete_column(
        db,
        column_id,
        request.state.company["id"],
        organization_access=actor.get("organization_access"),
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Column not found")
    return None

