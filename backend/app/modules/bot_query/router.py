from datetime import date
import os
from typing import Annotated, Any, Literal
from urllib.parse import quote, urlsplit

import httpx
import jwt
from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.capability_guard import require_capability
from app.core.company import Company
from app.core.database import get_async_session, get_tenant_session
from app.core.dependencies import get_tenant_db, resolve_task_actor
from app.modules.bot_query.page_contracts import (
    BotPrepostagemCancel,
    BotPrepostagemCreate,
    BotProductProfileUpdate,
    BotStockEntry,
    CorreiosStatus,
    MarginScenario,
    SKU,
    TrackingCode,
)
from app.modules.bot_query.services._common import _run_sync_sqlmodel
from app.modules.bot_query.services.margin import simulate_margin
from app.modules.bot_query.services.marketing_excel import (
    DOWNLOAD_TOKEN_TTL_SECONDS,
    create_marketing_excel_download_token,
    export_company_marketing_excel,
    verify_marketing_excel_download_token,
)
from app.modules.bot_query.services.write_operations import reserve_write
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
from app.modules.inventory import router as inventory_router
from app.modules.inventory.product_profile_service import ProductProfileService
from app.modules.organization.authorization import EffectiveAccess
from app.modules.inventory.schemas import ProductProfileResponse
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.shipping import correios_router
from app.modules.shipping.correios_service import CorreiosCwsService, CorreiosError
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
    """Authorize Clerk user + company membership and return the real resolved actor.

    Never elevate ordinary company members to admin/superuser; capability and
    superuser flags come exclusively from the authoritative request identity.
    """
    company_id = _validate_bot_request(request, require_write=require_write)
    actor = await resolve_task_actor(request, db)
    mcp_actor = dict(actor)
    org_access = mcp_actor.get("organization_access")
    if isinstance(org_access, EffectiveAccess) and not org_access.grants:
        # Legacy company members with no explicit organization capability
        # assignments keep membership-scoped bot-query behavior. They are
        # never elevated to admin/superuser.
        mcp_actor["organization_access"] = None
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


def _resolve_public_origin(request: Request) -> str:
    fwd_proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip()
    fwd_host = (request.headers.get("x-forwarded-host") or "").split(",")[0].strip()
    if fwd_proto and fwd_host:
        return f"{fwd_proto}://{fwd_host}".rstrip("/")
    mcp_resource_url = os.environ.get("PARETO_MCP_HTTP_RESOURCE_URL", "").strip()
    if mcp_resource_url:
        parsed_mcp = urlsplit(mcp_resource_url)
        if parsed_mcp.scheme and parsed_mcp.netloc:
            return f"{parsed_mcp.scheme}://{parsed_mcp.netloc}".rstrip("/")
    return str(request.base_url).rstrip("/")


@router.get("/marketing/export-excel")
async def export_bot_marketing_excel(
    request: Request,
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    product_sku: str | None = Query(None, max_length=120),
    channel: str | None = Query(None, max_length=80),
    response_format: Literal["base64", "binary"] = Query("base64"),
    include_base64: bool = Query(False),
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id, _ = await _resolve_mcp_actor(request, db, require_write=False)
    try:
        result = await export_company_marketing_excel(
            db,
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
            product_sku=product_sku,
            channel=channel,
            include_base64=include_base64 and response_format != "binary",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    xlsx_bytes = result.pop("xlsx_bytes")
    if response_format == "binary":
        return Response(
            content=xlsx_bytes,
            media_type=result["mime_type"],
            headers={"Content-Disposition": f'attachment; filename="{result["filename"]}"'},
        )

    company = getattr(request.state, "company", None) or {}
    token = create_marketing_excel_download_token(
        company_id=company_id,
        schema_name=str(company.get("schema_name") or "public"),
        start_date=result["period"]["start"],
        end_date=result["period"]["end"],
        product_sku=result.get("sku"),
        channel=None if result.get("channel") == "ALL" else result.get("channel"),
    )
    origin = _resolve_public_origin(request)
    url_filename = result["filename"].replace(" ", "_")
    result["download_url"] = f"{origin}/api/v1/bot-query/marketing/export-excel/download/{token}/{quote(url_filename, safe='')}"
    result["download_url_expires_in_seconds"] = DOWNLOAD_TOKEN_TTL_SECONDS
    return result


async def _serve_marketing_excel_download(token: str, meta_db: AsyncSession) -> Response:
    try:
        claims = verify_marketing_excel_download_token(token)
        company_id = int(claims["company_id"])
        dl_start = date.fromisoformat(str(claims["start_date"]))
        dl_end = date.fromisoformat(str(claims["end_date"]))
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise HTTPException(status_code=401, detail="Link de download inválido ou expirado.")

    company_row = (
        await meta_db.execute(
            select(Company).where(Company.id == company_id, Company.is_active == True)
        )
    ).scalar_one_or_none()
    if not company_row:
        raise HTTPException(status_code=403, detail="Empresa não autorizada.")

    schema_name = company_row.schema_name or "public"
    async for tenant_db in get_tenant_session(schema_name):
        result = await export_company_marketing_excel(
            tenant_db,
            company_id=company_id,
            start_date=dl_start,
            end_date=dl_end,
            product_sku=claims.get("product_sku"),
            channel=claims.get("channel"),
            include_base64=False,
        )
        xlsx_bytes = result.pop("xlsx_bytes")
        return Response(
            content=xlsx_bytes,
            media_type=result["mime_type"],
            headers={
                "Content-Disposition": f'attachment; filename="{result["filename"]}"',
                "Cache-Control": "no-store",
            },
        )
    raise HTTPException(status_code=500, detail="Falha ao abrir sessão da empresa.")


@router.get("/marketing/export-excel/download")
async def download_bot_marketing_excel_query(
    token: str = Query(..., min_length=10),
    meta_db: AsyncSession = Depends(get_async_session),
):
    return await _serve_marketing_excel_download(token, meta_db)


@router.get("/marketing/export-excel/download/{token}/{filename}")
async def download_bot_marketing_excel_path(
    token: str = Path(..., min_length=10),
    filename: str = Path(..., min_length=1),
    meta_db: AsyncSession = Depends(get_async_session),
):
    return await _serve_marketing_excel_download(token, meta_db)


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


@router.get("/sales/dashboard")
async def read_bot_sales_dashboard(
    request: Request,
    start_date: date,
    end_date: date,
    product_search: str | None = Query(None, min_length=1, max_length=120),
    channels: str | None = Query(None, min_length=1, max_length=400),
    comparison: Literal["previous_period", "same_period_last_year", "custom"] | None = None,
    previous_start: date | None = None,
    previous_end: date | None = None,
    include_products: bool = True,
    include_goal: bool = False,
    db: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.dashboard_service import DashboardService

    company_id = _validate_bot_request(request)
    if start_date > end_date or (end_date - start_date).days >= MAX_PERIOD_DAYS:
        raise HTTPException(status_code=400, detail="Período inválido ou superior a 366 dias.")
    if comparison == "custom":
        if (
            previous_start is None or previous_end is None or previous_start > previous_end
            or (previous_end - previous_start).days >= MAX_PERIOD_DAYS
        ):
            raise HTTPException(status_code=400, detail="Informe um período comparativo válido de até 366 dias.")
    elif previous_start is not None or previous_end is not None:
        raise HTTPException(status_code=400, detail="Datas comparativas exigem comparison=custom.")

    dashboard = await _run_sync_sqlmodel(
        db,
        lambda session: DashboardService.get_dashboard(
            session=session,
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
            product_search=product_search,
            channels=channels,
            include_products=include_products,
            include_previous=comparison is not None,
            comparison_type=comparison,
            previous_start=previous_start,
            previous_end=previous_end,
            include_goal=include_goal,
        ),
    )
    return {"start_date": start_date, "end_date": end_date, **dashboard.model_dump()}


@router.get("/sales/margin/simulation")
async def read_bot_margin_simulation(
    request: Request,
    scenario: Annotated[MarginScenario, Query()],
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id = _validate_bot_request(request)
    try:
        return await _run_sync_sqlmodel(db, lambda session: simulate_margin(session, company_id, scenario))
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/inventory/catalog")
async def read_bot_inventory_catalog(
    request: Request,
    search: str | None = Query(None, min_length=1, max_length=120),
    limit: int = Query(50, ge=1, le=MAX_INVENTORY_ROWS),
    include_hidden: bool = False,
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id = _validate_bot_request(request)
    items = await _run_sync_sqlmodel(
        db,
        lambda session: ProductProfileService.list_catalog(
            session, company_id, search=search, limit=limit + 1, include_hidden=include_hidden,
        ),
    )
    return {"items": items[:limit], "count": min(limit, len(items)), "has_more": len(items) > limit}


@router.get("/inventory/product")
async def read_bot_inventory_product(
    request: Request,
    sku: Annotated[SKU, Query()],
    db: AsyncSession = Depends(get_tenant_db),
):
    company_id = _validate_bot_request(request)
    product = await _run_sync_sqlmodel(
        db, lambda session: ProductProfileService.get_product_detail(session, company_id, sku),
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Produto não encontrado.")
    return product


@router.get("/correios/prepostagens")
async def read_bot_correios_prepostagens(
    request: Request,
    status: CorreiosStatus = "PREPOSTADO",
    codigo_objeto: Annotated[TrackingCode | None, Query()] = None,
    eticket: str | None = Query(None, min_length=1, max_length=40),
    logistica_reversa: Literal["S", "N"] | None = None,
    page: int = Query(0, ge=0),
    size: int = Query(20, ge=1, le=50),
    db: AsyncSession = Depends(get_tenant_db),
):
    _validate_bot_request(request)
    if codigo_objeto and eticket:
        raise HTTPException(status_code=400, detail="Informe codigo_objeto ou eticket.")
    result = await correios_router.list_prepostagens(
        request, status=status, codigo_objeto=codigo_objeto, eticket=eticket,
        logistica_reversa=logistica_reversa, page=page, size=size, session=db,
    )
    return result.model_dump(include={
        "page": True,
        "size": True,
        "has_next": True,
        "itens": {"__all__": {
            "id", "codigo_objeto", "eticket", "codigo_servico", "servico", "status_atual",
            "desc_status_atual", "data_hora", "prazo_postagem", "logistica_reversa",
            "remetente_cidade_uf", "destinatario_cidade_uf",
        }},
    })


@router.get("/correios/tracking")
async def read_bot_correios_tracking(
    request: Request,
    codigo_objeto: Annotated[TrackingCode, Query()],
    db: AsyncSession = Depends(get_tenant_db),
):
    _validate_bot_request(request)
    return await correios_router.track_objeto(codigo_objeto, request, session=db)


@router.get("/correios/embalagens")
async def read_bot_correios_embalagens(
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    _validate_bot_request(request)
    items = await correios_router.list_embalagens(request, session=db)
    return {"items": items, "count": len(items)}


@router.patch("/inventory/product")
async def update_bot_inventory_product(
    request: Request,
    payload: BotProductProfileUpdate,
    db: AsyncSession = Depends(get_tenant_db),
) -> ProductProfileResponse:
    company_id = _validate_bot_request(request, require_write=True)
    await require_capability(request, db, "inventory.update", allow_any_active_team=True)
    item = (await db.execute(
        ProductProfileService.inventory_item_query(company_id, payload.sku).limit(1).with_for_update()
    )).scalars().first()
    sku = (item.sku or payload.sku).strip() if item else payload.sku
    if item is None and await _run_sync_sqlmodel(
        db, lambda session: ProductProfileService.get_profile(session, company_id, sku),
    ) is None:
        raise HTTPException(status_code=404, detail="Produto não encontrado.")
    profile = await inventory_router.record_product_profile_update(
        request, sku, payload.changes, db, source_client="mcp",
    )
    result = ProductProfileResponse.model_validate(profile)
    await db.commit()
    AnalyticsService.clear_cache()
    return result


@router.post("/inventory/movements", status_code=201)
async def create_bot_inventory_entry(
    request: Request,
    payload: BotStockEntry,
    db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    company_id = _validate_bot_request(request, require_write=True)
    await require_capability(request, db, "inventory.update", allow_any_active_team=True)
    record, replay = await reserve_write(
        db, company_id=company_id, operation="inventory.entry", idempotency_key=payload.idempotency_key,
        payload=payload.model_dump(exclude={"idempotency_key"}),
    )
    if replay is not None:
        return replay
    movement = await inventory_router.record_inventory_entry(request, payload.sku, payload, db, source_client="mcp")
    result = movement.model_dump(mode="json")
    record.response = result
    await db.commit()
    AnalyticsService.clear_cache()
    return result


@router.post("/correios/prepostagens", status_code=201)
async def create_bot_correios_prepostagem(
    request: Request,
    payload: BotPrepostagemCreate,
    db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    company_id = _validate_bot_request(request, require_write=True)
    actor = await require_capability(request, db, "operations.manage", allow_any_active_team=True)
    try:
        CorreiosCwsService.build_create_payload(payload.payload)
    except (CorreiosError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="Dados inválidos para emissão da pré-postagem.") from exc
    record, replay = await reserve_write(
        db, company_id=company_id, operation="correios.create", idempotency_key=payload.idempotency_key,
        payload=payload.payload.model_dump(mode="json"), external=True,
    )
    if replay is not None:
        return replay
    try:
        created = await correios_router.record_prepostagem_creation(
            payload.payload, request, db, actor_id=actor["id"], source_client="mcp",
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Correios não confirmou a emissão.") from exc
    except HTTPException as exc:
        if 400 <= exc.status_code < 500:
            await db.delete(record)
            await db.commit()
        raise
    if not (created.id or created.codigo_objeto or created.eticket):
        raise HTTPException(status_code=502, detail="Correios não retornou um identificador da pré-postagem.")
    result = created.model_dump(exclude={"raw"}, mode="json")
    record.response = result
    await db.commit()
    return result


@router.post("/correios/prepostagens/cancel")
async def cancel_bot_correios_prepostagem(
    request: Request,
    payload: BotPrepostagemCancel,
    db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    company_id = _validate_bot_request(request, require_write=True)
    actor = await require_capability(request, db, "operations.manage", allow_any_active_team=True)
    record, replay = await reserve_write(
        db, company_id=company_id, operation="correios.cancel", idempotency_key=payload.idempotency_key,
        payload={"prepostagem_id": payload.prepostagem_id}, external=True,
    )
    if replay is not None:
        return replay
    try:
        provider_result = await correios_router.record_prepostagem_cancellation(
            payload.prepostagem_id, request, db, actor_id=actor["id"], source_client="mcp",
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Correios não confirmou o cancelamento.") from exc
    except HTTPException as exc:
        if 400 <= exc.status_code < 500:
            await db.delete(record)
            await db.commit()
        raise
    result = {
        "prepostagem_id": payload.prepostagem_id,
        "request_accepted": True,
        "resultado_cancelamento": provider_result.get("resultadoCancelamento"),
    }
    record.response = result
    await db.commit()
    return result
