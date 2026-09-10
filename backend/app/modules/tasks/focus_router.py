"""HTTP adapter for the daily plan and focus state machine."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError

from app.core.dependencies import get_tenant_db, resolve_task_actor
from app.modules.tasks import focus_copilot, focus_service, resource_service, service as task_service
from app.modules.tasks.execution_schemas import (
    ApplyProposalRequest,
    ApplyProposalResponse,
    TaskExecutionContextResponse,
    TaskResourceLinkCreate,
    TaskResourceLinkResponse,
)
from app.modules.tasks.focus_schemas import (
    BlockCommand,
    FocusCommand,
    FocusCopilotSuggestionResponse,
    DailyPlanItemResponse,
    FocusStateResponse,
    PlanItemCreate,
    PlanItemScheduleUpdate,
    PlanReorder,
    QuickCaptureCreate,
    TaskActivityResponse,
    TaskActivityFeedResponse,
    TaskContextResponse,
    TaskFocusPlanResponse,
    TaskFocusPlanUpdate,
    UnifiedCalendarResponse,
)
from app.modules.tasks.schemas import TaskResponse

router = APIRouter()


def _date_or_today(value: Optional[date]) -> date:
    # The client sends its local calendar date. If omitted, UTC is the safe
    # server-side fallback and the response includes the authoritative time.
    from app.core.time import utcnow

    return value or utcnow().date()


@router.get("/{task_id}/focus-plan", response_model=TaskFocusPlanResponse)
async def get_focus_plan(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.get_task_focus_plan(
            db, request.state.company["id"], actor, task_id
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.put("/{task_id}/focus-plan", response_model=TaskFocusPlanResponse)
async def update_focus_plan(
    task_id: int,
    payload: TaskFocusPlanUpdate,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.update_task_focus_plan(
            db, request.state.company["id"], actor, task_id, payload
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/{task_id}/focus-plan/suggest", response_model=FocusCopilotSuggestionResponse)
async def suggest_focus_plan(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Suggest an execution plan without persisting or changing the task."""
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_copilot.suggest_focus_plan(
            db, request.state.company["id"], actor, task_id
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        # Missing provider credentials and unusable model output are service
        # availability failures, not malformed user input.
        raise HTTPException(status_code=503, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.get("/focus-state", response_model=FocusStateResponse)
@router.get("/my-day", response_model=FocusStateResponse)
async def focus_state(
    request: Request,
    date: Optional[date] = Query(None, description="Data local do plano (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    return await focus_service.get_focus_state(db, request.state.company["id"], actor, _date_or_today(date))


@router.post("/my-day/items", response_model=DailyPlanItemResponse)
async def add_my_day_item(
    payload: PlanItemCreate,
    request: Request,
    date: Optional[date] = Query(None, description="Data local do plano (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.add_plan_item(
            db,
            request.state.company["id"],
            actor,
            _date_or_today(date),
            payload.task_id,
            payload.position,
            payload.scheduled_start_at,
            payload.scheduled_end_at,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.put("/my-day/items", response_model=FocusStateResponse)
async def reorder_my_day(
    payload: PlanReorder,
    request: Request,
    date: Optional[date] = Query(None, description="Data local do plano (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.reorder_plan(
            db,
            request.state.company["id"],
            actor,
            _date_or_today(date),
            payload.task_ids,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/my-day/items/{task_id}", response_model=FocusStateResponse)
async def update_my_day_item_schedule(
    task_id: int,
    payload: PlanItemScheduleUpdate,
    request: Request,
    date: Optional[date] = Query(None, description="Data local do plano (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.update_plan_item_schedule(
            db,
            request.state.company["id"],
            actor,
            _date_or_today(date),
            task_id,
            payload.scheduled_start_at,
            payload.scheduled_end_at,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/my-day/candidates", response_model=list[TaskResponse])
async def my_day_candidates(
    request: Request,
    date: Optional[date] = Query(None, description="Data local do plano (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    tasks = await focus_service.get_plan_candidates(
        db,
        request.state.company["id"],
        actor,
        _date_or_today(date),
    )
    return [task_service.task_to_response(task) for task in tasks]


@router.delete("/my-day/items/{task_id}", response_model=FocusStateResponse)
async def remove_my_day_item(
    task_id: int,
    request: Request,
    date: Optional[date] = Query(None, description="Data local do plano (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.remove_plan_item(
            db,
            request.state.company["id"],
            actor,
            _date_or_today(date),
            task_id,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.post("/my-day/quick-capture", response_model=FocusStateResponse, status_code=201)
async def quick_capture(
    payload: QuickCaptureCreate,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    if not payload.title.strip():
        raise HTTPException(status_code=422, detail="O título é obrigatório.")
    try:
        return await focus_service.quick_capture_task(
            db,
            request.state.company["id"],
            actor,
            payload,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.post("/focus/start", response_model=FocusStateResponse)
async def start_focus(
    payload: FocusCommand,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    if payload.task_id is None:
        raise HTTPException(status_code=422, detail="task_id é obrigatório para iniciar foco.")
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.start_focus(
            db,
            request.state.company["id"],
            actor,
            payload.task_id,
            payload.source_client,
            payload.local_date,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except IntegrityError:
        raise HTTPException(status_code=409, detail="Já existe uma sessão de foco ativa para este usuário.")


@router.post("/focus/pause", response_model=FocusStateResponse)
async def pause_focus(
    payload: Optional[FocusCommand],
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.pause_focus(
            db,
            request.state.company["id"],
            actor,
            (payload.reason if payload and payload.reason else "paused"),
            payload.local_date if payload else None,
            payload.source_client if payload else "web",
        )
    except LookupError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.post("/focus/switch", response_model=FocusStateResponse)
async def switch_focus(
    payload: FocusCommand,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    if payload.task_id is None:
        raise HTTPException(status_code=422, detail="task_id é obrigatório para trocar foco.")
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.start_focus(
            db,
            request.state.company["id"],
            actor,
            payload.task_id,
            payload.source_client,
            payload.local_date,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except IntegrityError:
        raise HTTPException(status_code=409, detail="Já existe uma sessão de foco ativa para este usuário.")


@router.post("/focus/complete", response_model=FocusStateResponse)
async def complete_focus(
    payload: FocusCommand,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    if payload.task_id is None:
        raise HTTPException(status_code=422, detail="task_id é obrigatório para concluir foco.")
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.complete_focus(
            db, request.state.company["id"], actor, payload.task_id, payload.local_date, payload.source_client
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except task_service.TaskWorkflowConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/calendar", response_model=UnifiedCalendarResponse)
async def unified_calendar(
    request: Request,
    start: date = Query(..., description="Início do intervalo (YYYY-MM-DD)"),
    end: date = Query(..., description="Fim inclusivo do intervalo (YYYY-MM-DD)"),
    scope: Optional[str] = Query(None, description="general, team, personal ou private"),
    team_id: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_tenant_db),
):
    """Return the canonical calendar projection for web and widget clients."""
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.get_unified_calendar(
            db,
            request.state.company["id"],
            actor,
            start,
            end,
            scope,
            team_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/{task_id}/block", response_model=TaskResponse)
async def block_task(
    task_id: int,
    request: Request,
    payload: BlockCommand,
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        task = await focus_service.block_task(
            db,
            request.state.company["id"],
            actor,
            task_id,
            payload.reason,
            payload.source_client,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return task_service.task_to_response(task)


@router.post("/{task_id}/unblock", response_model=TaskResponse)
async def unblock_task(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        task = await focus_service.unblock_task(
            db,
            request.state.company["id"],
            actor,
            task_id,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    return task_service.task_to_response(task)


@router.get("/{task_id}/activity", response_model=list[TaskActivityResponse])
async def task_activity(
    task_id: int,
    request: Request,
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.get_task_activity(
            db,
            request.state.company["id"],
            actor,
            task_id,
            limit,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/{task_id}/context", response_model=TaskContextResponse)
async def task_context(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Return the compact deterministic context for web, widget and AI."""
    actor = await resolve_task_actor(request, db)
    try:
        return await focus_service.get_task_context(
            db,
            request.state.company["id"],
            actor,
            task_id,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/activity", response_model=list[TaskActivityFeedResponse])
async def activity_feed(
    request: Request,
    limit: int = Query(50, ge=1, le=100),
    event_type: Optional[str] = Query(None, max_length=40),
    db: AsyncSession = Depends(get_tenant_db),
):
    """Return the authorized operational history for the current company."""
    actor = await resolve_task_actor(request, db)
    return await focus_service.get_activity_feed(
        db,
        request.state.company["id"],
        actor,
        limit,
        event_type,
    )


@router.post("/{task_id}/resource-links", response_model=TaskResourceLinkResponse)
async def create_resource_link(
    task_id: int,
    payload: TaskResourceLinkCreate,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await resource_service.create_resource_link(
            db, request.state.company["id"], actor, task_id, payload
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/{task_id}/resource-links/{link_id}")
async def delete_resource_link(
    task_id: int,
    link_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        await resource_service.delete_resource_link(
            db, request.state.company["id"], actor, task_id, link_id
        )
        return {"ok": True, "deleted_id": link_id}
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))


@router.get("/{task_id}/resource-links", response_model=list[TaskResourceLinkResponse])
async def list_resource_links(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    actor = await resolve_task_actor(request, db)
    try:
        return await resource_service.list_resource_links(
            db, request.state.company["id"], actor, task_id
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/{task_id}/execution-context", response_model=TaskExecutionContextResponse)
async def task_execution_context(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Return the complete typed execution context with operational facts and findings."""
    actor = await resolve_task_actor(request, db)
    try:
        return await resource_service.get_task_execution_context(
            db, request.state.company["id"], actor, task_id
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/{task_id}/execution-checks", response_model=TaskExecutionContextResponse)
async def task_execution_checks(
    task_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Rerun deterministic domain checks and return the refreshed execution context."""
    actor = await resolve_task_actor(request, db)
    try:
        return await resource_service.get_task_execution_context(
            db, request.state.company["id"], actor, task_id
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/{task_id}/proposals/{proposal_id}/apply", response_model=ApplyProposalResponse)
async def apply_execution_proposal(
    task_id: int,
    proposal_id: str,
    payload: ApplyProposalRequest,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Apply an execution proposal (e.g. create subtask or checklist item)."""
    actor = await resolve_task_actor(request, db)
    try:
        return await resource_service.apply_execution_proposal(
            db, request.state.company["id"], actor, task_id, proposal_id, payload.parameters
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


