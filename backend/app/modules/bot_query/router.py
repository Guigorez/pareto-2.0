from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_async_session
from app.core.dependencies import get_tenant_db, resolve_task_actor
from app.modules.bot_query.service import (
    MAX_INVENTORY_ROWS,
    MAX_LIST_ROWS,
    MAX_PERIOD_DAYS,
    create_company_luneta_log,
    create_company_task,
    delete_company_marketing_spend,
    get_company_luneta_period,
    get_company_marketing_dashboard,
    get_company_marketing_grid,
    get_company_marketing_guidance,
    list_authorized_companies,
    list_company_cases,
    list_company_luneta_cycles,
    list_company_luneta_logs,
    list_company_marketing_groups,
    list_company_tasks,
    manage_company_marketing_group,
    open_or_update_company_case,
    query_company,
    register_task_evidence_and_review,
    reprocess_company_marketing,
    resolve_company_case,
    save_company_luneta_goal,
    update_company_task,
    upsert_company_marketing_spend,
)
from app.modules.tasks import service as tasks_service
from app.modules.tasks.schemas import TaskStatus

router = APIRouter(prefix="/api/v1/bot-query", tags=["Bot query"])


class BotTaskCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    status: TaskStatus = "todo"
    priority: str = Field(default="medium", max_length=32)
    due_date: date | None = None
    project: str | None = Field(default=None, max_length=100)
    visibility_scope: Literal["general", "team", "personal", "private"] = "general"
    team_id: str | None = Field(default=None, max_length=64)
    tags: list[str] = Field(default_factory=list, max_length=20)
    assignee_ids: list[str] = Field(default_factory=list, max_length=20)
    checklist_items: list[str] = Field(default_factory=list, max_length=50)
    requires_evidence: bool = False
    submit_for_approval: bool = False


class BotTaskUpdateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    status: TaskStatus | None = None
    priority: str | None = Field(default=None, max_length=32)
    due_date: date | None = None
    tags: list[str] | None = Field(default=None, max_length=20)
    assignee_ids: list[str] | None = Field(default=None, max_length=20)
    comment: str | None = Field(default=None, max_length=2000)
    expected_version: int | None = Field(default=None, ge=1)


class BotTaskEvidenceReviewRequest(BaseModel):
    evidence_text: str | None = Field(default=None, max_length=2000)
    evidence_url: str | None = Field(default=None, max_length=500)
    evidence_protocol: str | None = Field(default=None, max_length=100)
    submit_for_review: bool = False


class BotCaseUpsertRequest(BaseModel):
    category: str = Field(min_length=1, max_length=64)
    cause_identifier: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=255)
    description: str = Field(min_length=1, max_length=5000)
    severity: str = Field(default="MEDIUM", max_length=32)
    status: str = Field(default="OPEN", max_length=32)
    affected_skus: list[str] = Field(default_factory=list, max_length=100)
    submit_task_for_approval: bool = False


class BotCaseResolveRequest(BaseModel):
    resolution_evidence: str = Field(min_length=5, max_length=5000)


class BotLunetaProductInput(BaseModel):
    product_code: str = Field(min_length=1, max_length=120)
    product_name: str | None = Field(default=None, max_length=255)
    target_volume: int = Field(default=0, ge=0)
    weekly_config: list[dict[str, Any]] = Field(default_factory=list, max_length=12)


class BotLunetaGoalSaveRequest(BaseModel):
    status: Literal["draft", "active", "completed"] = "draft"
    products: list[BotLunetaProductInput] = Field(default_factory=list, max_length=500)


class BotLunetaLogCreateRequest(BaseModel):
    sku: str | None = Field(default=None, max_length=120)
    product_name: str | None = Field(default=None, max_length=255)
    week_number: int | None = Field(default=None, ge=1, le=53)
    action_type: str = Field(default="note", min_length=1, max_length=64)
    old_value: str | None = Field(default=None, max_length=255)
    new_value: str | None = Field(default=None, max_length=255)
    description: str = Field(min_length=1, max_length=2000)


class BotMarketingSpendUpsertRequest(BaseModel):
    mode: Literal["daily", "weekly"] = "daily"
    entries: list[dict[str, Any]] | None = Field(default=None, max_length=500)
    weekly_entry: dict[str, Any] | None = None


class BotMarketingGroupManageRequest(BaseModel):
    action: Literal["create_group", "update_group", "delete_group", "add_item", "update_item", "delete_item"]
    group_id: int | None = Field(default=None, ge=1)
    item_id: int | None = Field(default=None, ge=1)
    payload: dict[str, Any] | None = None


class BotMarketingReprocessRequest(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    product_sku: str | None = Field(default=None, max_length=120)
    channel: str | None = Field(default=None, max_length=80)
    rebuild_snapshots: bool = True
    rebuild_safety_profiles: bool = True
    window_days: int = Field(default=90, ge=7, le=365)


def _validate_oauth_scopes(request: Request, *, require_write: bool = False) -> None:
    if not request.headers.get("authorization", "").startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Autenticação obrigatória.")
    user = getattr(request.state, "user", {}) or {}
    if user.get("is_oauth_token"):
        scopes = set(user.get("oauth_scopes") or [])
        needed = "pareto:write" if require_write else "pareto:read"
        if needed not in scopes:
            raise HTTPException(status_code=403, detail=f"Escopo OAuth {needed} obrigatório.")


def _validate_bot_request(request: Request, *, require_write: bool = False) -> int:
    _validate_oauth_scopes(request, require_write=require_write)
    if not (request.headers.get("x-company-slug") or "").strip():
        raise HTTPException(status_code=400, detail="x-company-slug explícito é obrigatório.")
    company = getattr(request.state, "company", None)
    if not company or not company.get("id"):
        raise HTTPException(status_code=403, detail="Empresa não autorizada.")
    return int(company["id"])


async def _resolve_mcp_actor(
    request: Request,
    db: AsyncSession,
    *,
    require_write: bool = False,
) -> tuple[int, dict]:
    """Authorize Clerk user + company membership; grant full MCP tool execution inside company."""
    company_id = _validate_bot_request(request, require_write=require_write)
    actor = await resolve_task_actor(request, db)
    mcp_actor = {
        **actor,
        "role": "admin",
        "is_superuser": True,
        "organization_access": None,
    }
    return company_id, mcp_actor


@router.get("/companies")
async def read_bot_companies(
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    _validate_oauth_scopes(request, require_write=False)
    user = getattr(request.state, "user", {}) or {}
    return await list_authorized_companies(db, user=user)


@router.get("")
async def read_bot_query(
    request: Request,
    start_date: date = Query(...),
    end_date: date = Query(...),
    channel: str | None = Query(None, max_length=80),
    sku: str | None = Query(None, max_length=120),
    inventory_limit: int = Query(MAX_INVENTORY_ROWS, ge=1, le=MAX_INVENTORY_ROWS),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    if start_date > end_date or (end_date - start_date).days >= MAX_PERIOD_DAYS:
        raise HTTPException(status_code=400, detail="Período inválido ou superior a 366 dias.")
    for name, value in (("channel", channel), ("sku", sku)):
        if value is not None and not value.strip():
            raise HTTPException(status_code=400, detail=f"{name} não pode estar vazio.")
    return await query_company(
        db,
        company_id=company_id,
        start_date=start_date,
        end_date=end_date,
        channel=channel,
        sku=sku,
        inventory_limit=inventory_limit,
    )


@router.get("/tasks")
async def read_bot_tasks(
    request: Request,
    status: str | None = Query(None, max_length=32),
    priority: str | None = Query(None, max_length=32),
    due_date: date | None = Query(None),
    scope: str | None = Query(None, max_length=24),
    team_id: str | None = Query(None, max_length=64),
    limit: int = Query(50, ge=1, le=MAX_LIST_ROWS),
    include_checklist: bool = Query(False),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=False)
    return await list_company_tasks(
        db,
        company_id=company_id,
        actor=actor,
        status=status,
        priority=priority,
        due_date=due_date,
        scope=scope,
        team_id=team_id,
        limit=limit,
        include_checklist=include_checklist,
    )


@router.post("/tasks", status_code=201)
async def create_bot_task(
    request: Request,
    payload: BotTaskCreateRequest,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        return await create_company_task(
            db,
            company_id=company_id,
            actor=actor,
            title=payload.title,
            description=payload.description,
            status=payload.status,
            priority=payload.priority,
            due_date=payload.due_date,
            project=payload.project,
            visibility_scope=payload.visibility_scope,
            team_id=payload.team_id,
            tags=payload.tags,
            assignee_ids=payload.assignee_ids,
            checklist_items=payload.checklist_items,
            requires_evidence=payload.requires_evidence,
            submit_for_approval=payload.submit_for_approval,
            request_id=getattr(request.state, "request_id", None),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/tasks/{task_id}")
async def update_bot_task(
    task_id: int,
    request: Request,
    payload: BotTaskUpdateRequest,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        result = await update_company_task(
            db,
            company_id=company_id,
            actor=actor,
            task_id=task_id,
            title=payload.title,
            description=payload.description,
            status=payload.status,
            priority=payload.priority,
            due_date=payload.due_date,
            tags=payload.tags,
            assignee_ids=payload.assignee_ids,
            comment=payload.comment,
            expected_version=payload.expected_version,
            request_id=getattr(request.state, "request_id", None),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except (tasks_service.TaskVersionConflict, tasks_service.TaskWorkflowConflict) as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if result is None:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada.")
    return result


@router.post("/tasks/{task_id}/evidence-review")
async def register_bot_task_evidence_and_review(
    task_id: int,
    request: Request,
    payload: BotTaskEvidenceReviewRequest,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        result = await register_task_evidence_and_review(
            db,
            company_id=company_id,
            actor=actor,
            task_id=task_id,
            evidence_text=payload.evidence_text,
            evidence_url=payload.evidence_url,
            evidence_protocol=payload.evidence_protocol,
            submit_for_review=payload.submit_for_review,
            request_id=getattr(request.state, "request_id", None),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    if result is None:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada.")
    return result


@router.get("/cases")
async def read_bot_cases(
    request: Request,
    status: str | None = Query(None, max_length=32),
    category: str | None = Query(None, max_length=64),
    limit: int = Query(50, ge=1, le=MAX_LIST_ROWS),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    return await list_company_cases(
        db,
        company_id=company_id,
        status=status,
        category=category,
        limit=limit,
    )


@router.post("/cases", status_code=201)
async def upsert_bot_case(
    request: Request,
    payload: BotCaseUpsertRequest,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        return await open_or_update_company_case(
            db,
            company_id=company_id,
            actor=actor,
            category=payload.category,
            cause_identifier=payload.cause_identifier,
            title=payload.title,
            description=payload.description,
            severity=payload.severity,
            status=payload.status,
            affected_skus=payload.affected_skus,
            submit_task_for_approval=payload.submit_task_for_approval,
            request_id=getattr(request.state, "request_id", None),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/cases/{case_id}/resolve")
async def resolve_bot_case(
    case_id: str,
    request: Request,
    payload: BotCaseResolveRequest,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        return await resolve_company_case(
            db,
            company_id=company_id,
            actor=actor,
            case_id=case_id,
            resolution_evidence=payload.resolution_evidence,
            request_id=getattr(request.state, "request_id", None),
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/luneta/cycles")
async def read_bot_luneta_cycles(
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    return await list_company_luneta_cycles(db, company_id=company_id)


@router.get("/luneta/{year}/{month}")
async def read_bot_luneta_period(
    request: Request,
    year: int = Path(..., ge=2020, le=2100),
    month: int = Path(..., ge=1, le=12),
    sku: str | None = Query(None, max_length=120),
    include_context: bool = Query(False),
    include_ai_insights: bool = Query(True),
    include_sop_preview: bool = Query(False),
    sheet_id: int | None = Query(None, ge=1),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    try:
        return await get_company_luneta_period(
            db,
            company_id=company_id,
            year=year,
            month=month,
            sku=sku,
            include_context=include_context,
            include_ai_insights=include_ai_insights,
            include_sop_preview=include_sop_preview,
            sheet_id=sheet_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/luneta/{year}/{month}")
async def save_bot_luneta_goal(
    request: Request,
    payload: BotLunetaGoalSaveRequest,
    year: int = Path(..., ge=2020, le=2100),
    month: int = Path(..., ge=1, le=12),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        return await save_company_luneta_goal(
            db,
            company_id=company_id,
            actor=actor,
            year=year,
            month=month,
            products=[item.model_dump() for item in payload.products],
            status=payload.status,
            request_id=getattr(request.state, "request_id", None),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/luneta/{year}/{month}/logs")
async def read_bot_luneta_logs(
    request: Request,
    year: int = Path(..., ge=2020, le=2100),
    month: int = Path(..., ge=1, le=12),
    sku: str | None = Query(None, max_length=120),
    limit: int = Query(50, ge=1, le=MAX_LIST_ROWS),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    try:
        return await list_company_luneta_logs(
            db,
            company_id=company_id,
            year=year,
            month=month,
            sku=sku,
            limit=limit,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/luneta/{year}/{month}/logs", status_code=201)
async def create_bot_luneta_log(
    request: Request,
    payload: BotLunetaLogCreateRequest,
    year: int = Path(..., ge=2020, le=2100),
    month: int = Path(..., ge=1, le=12),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        return await create_company_luneta_log(
            db,
            company_id=company_id,
            actor=actor,
            year=year,
            month=month,
            description=payload.description,
            action_type=payload.action_type,
            sku=payload.sku,
            product_name=payload.product_name,
            week_number=payload.week_number,
            old_value=payload.old_value,
            new_value=payload.new_value,
            request_id=getattr(request.state, "request_id", None),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/marketing/dashboard")
async def read_bot_marketing_dashboard(
    request: Request,
    start_date: date = Query(...),
    end_date: date = Query(...),
    compare_start_date: date | None = Query(None),
    compare_end_date: date | None = Query(None),
    channel: str | None = Query(None, max_length=80),
    product_sku: str | None = Query(None, max_length=120),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    try:
        return await get_company_marketing_dashboard(
            db,
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
            compare_start_date=compare_start_date,
            compare_end_date=compare_end_date,
            channel=channel,
            product_sku=product_sku,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/marketing/grid")
async def read_bot_marketing_grid(
    request: Request,
    start_date: date = Query(...),
    end_date: date = Query(...),
    product_sku: str | None = Query(None, max_length=120),
    channel: str | None = Query(None, max_length=80),
    include_daily: bool = Query(True),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    try:
        return await get_company_marketing_grid(
            db,
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
            product_sku=product_sku,
            channel=channel,
            include_daily=include_daily,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/marketing/groups")
async def read_bot_marketing_groups(
    request: Request,
    channel: str | None = Query(None, max_length=80),
    status: str | None = Query(None, max_length=32),
    include_items: bool = Query(True),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    try:
        return await list_company_marketing_groups(
            db,
            company_id=company_id,
            channel=channel,
            status=status,
            include_items=include_items,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/marketing/guidance")
async def read_bot_marketing_guidance(
    request: Request,
    sku: str | None = Query(None, max_length=120),
    channel: str = Query("geral", max_length=80),
    period: str | None = Query(None, max_length=16),
    include_safety_profiles: bool = Query(True),
    window_days: int = Query(90, ge=7, le=365),
    include_daily_snapshots: bool = Query(False),
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    try:
        return await get_company_marketing_guidance(
            db,
            company_id=company_id,
            sku=sku,
            channel=channel,
            period=period,
            include_safety_profiles=include_safety_profiles,
            window_days=window_days,
            include_daily_snapshots=include_daily_snapshots,
            start_date=start_date,
            end_date=end_date,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/marketing/spend")
async def upsert_bot_marketing_spend(
    request: Request,
    payload: BotMarketingSpendUpsertRequest,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        return await upsert_company_marketing_spend(
            db,
            company_id=company_id,
            actor=actor,
            mode=payload.mode,
            entries=payload.entries,
            weekly_entry=payload.weekly_entry,
            request_id=getattr(request.state, "request_id", None),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/marketing/spend")
async def delete_bot_marketing_spend(
    request: Request,
    spend_id: int | None = Query(None, ge=1),
    product_sku: str | None = Query(None, max_length=120),
    channel: str | None = Query(None, max_length=80),
    week_start_date: date | None = Query(None),
    ads_group_id: int | None = Query(None, ge=1),
    confirm_import_managed: bool = Query(False),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        return await delete_company_marketing_spend(
            db,
            company_id=company_id,
            actor=actor,
            spend_id=spend_id,
            product_sku=product_sku,
            channel=channel,
            week_start_date=week_start_date,
            ads_group_id=ads_group_id,
            confirm_import_managed=confirm_import_managed,
            request_id=getattr(request.state, "request_id", None),
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/marketing/groups")
async def manage_bot_marketing_group(
    request: Request,
    payload: BotMarketingGroupManageRequest,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        return await manage_company_marketing_group(
            db,
            company_id=company_id,
            actor=actor,
            action=payload.action,
            group_id=payload.group_id,
            item_id=payload.item_id,
            payload=payload.payload,
            request_id=getattr(request.state, "request_id", None),
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/marketing/reprocess")
async def reprocess_bot_marketing(
    request: Request,
    payload: BotMarketingReprocessRequest,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, actor = await _resolve_mcp_actor(request, db, require_write=True)
    try:
        return await reprocess_company_marketing(
            db,
            company_id=company_id,
            actor=actor,
            start_date=payload.start_date,
            end_date=payload.end_date,
            product_sku=payload.product_sku,
            channel=payload.channel,
            rebuild_snapshots=payload.rebuild_snapshots,
            rebuild_safety_profiles=payload.rebuild_safety_profiles,
            window_days=payload.window_days,
            request_id=getattr(request.state, "request_id", None),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
