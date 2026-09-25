import json
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import get_current_user, get_tenant_db as get_async_session
from app.core.time import utcnow
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.sales.product_filters import is_animoshop_company

from .access import require_finance_capability
from .boleto_parser import (
    decodificar_linha_digitavel,
    extrair_dados_boleto_de_imagem,
    extrair_dados_boleto_de_pdf,
)
from .models import FinancialPosting, PostingStatus, PostingType
from .schemas import (
    Attachment,
    BoletoData,
    BoletoParseResponse,
    CategoryCreate,
    CategoryRead,
    CategoryUpdate,
    DRESubcategoryCreate,
    DRESubcategoryRead,
    DRESubcategoryUpdate,
    PostingAuditItem,
    PostingCommentCreate,
    PostingCommentRead,
    PostingCreate,
    PostingRead,
    PostingUpdate,
)
from .services import CategoryService, FinanceService
from .dre_schemas import (
    DREResponse,
    DREComparativeResponse,
    DREPeriodClosingResponse,
    DRESubmitReviewRequest,
    DREReviewDecisionRequest,
    DREPresentRequest,
    DREYearSummaryItem,
)
from .dre_service import DREService

router = APIRouter()

UPLOAD_DIR = Path("uploads/finance")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

_AUDIT_POSTING_FIELDS = (
    "type",
    "title",
    "category_id",
    "dre_subcategory",
    "competence_date",
    "due_date",
    "payment_date",
    "amount",
    "fines",
    "interest",
    "status",
    "beneficiary",
    "payment_method",
)
def _posting_audit_snapshot(posting: FinancialPosting) -> dict:
    return {
        field: getattr(posting, field)
        for field in _AUDIT_POSTING_FIELDS
        if getattr(posting, field, None) is not None
    }


def _posting_payload_for_audit(payload: PostingCreate | PostingUpdate) -> dict:
    values = payload.model_dump(exclude_unset=True)
    return {
        field: values[field]
        for field in _AUDIT_POSTING_FIELDS
        if field in values
    }


def _dre_subcategory_audit_snapshot(item) -> dict:
    return {
        "code": item.code,
        "label": item.label,
        "block": item.block,
        "sort_order": item.sort_order,
        "is_active": item.is_active,
    }


def _map_to_schema(posting: FinancialPosting, category_map: Dict[int, str]) -> PostingRead:
    # Manual mapping to handle attachments JSON -> List[Attachment]
    data = posting.model_dump()
    try:
        attachments_data = json.loads(posting.attachments)
        if isinstance(attachments_data, list):
           data["attachments"] = [Attachment(**a) if isinstance(a, dict) else a for a in attachments_data]
        else:
           data["attachments"] = []
    except (json.JSONDecodeError, TypeError, KeyError):
        data["attachments"] = []

    # Populate denormalized category_name
    cat_id = posting.category_id
    data["category_name"] = category_map.get(cat_id) if cat_id is not None else None

    return PostingRead(**data)


@router.post("/postings", response_model=PostingRead)
async def create_posting(
    request: Request,
    posting_in: PostingCreate,
    session: AsyncSession = Depends(get_async_session)
):
    await require_finance_capability(request, session, "finance.manage")
    company_id = request.state.company["id"]
    posting = await FinanceService.create_posting(session, posting_in, company_id)
    record_audit_event(
        session,
        company_id=company_id,
        action="finance.posting_created",
        entity_type="financial_posting",
        entity_id=posting.id,
        entity_label_snapshot=posting.title,
        changes=_posting_audit_snapshot(posting),
        **audit_request_context(request),
    )
    category_map = await FinanceService.get_category_map(session, company_id)
    return _map_to_schema(posting, category_map)

@router.get("/postings", response_model=List[PostingRead])
async def list_postings(
    request: Request,
    status: Optional[PostingStatus] = None,
    type: Optional[PostingType] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    offset: int = 0,
    limit: int = 50,
    date_basis: Optional[str] = "due_date",
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    postings = await FinanceService.list_postings(
        session, company_id, status, type, start_date, end_date, offset, limit, date_basis=date_basis
    )
    category_map = await FinanceService.get_category_map(session, company_id)
    return [_map_to_schema(p, category_map) for p in postings]

@router.get("/postings/{posting_id}", response_model=PostingRead)
async def get_posting(
    request: Request,
    posting_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    category_map = await FinanceService.get_category_map(session, company_id)
    return _map_to_schema(posting, category_map)

@router.get("/postings/recurrence/{recurrence_id}", response_model=List[PostingRead])
async def list_recurrence(
    request: Request,
    recurrence_id: str,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    postings = await FinanceService.list_by_recurrence(session, recurrence_id, company_id)
    category_map = await FinanceService.get_category_map(session, company_id)
    return [_map_to_schema(p, category_map) for p in postings]

@router.put("/postings/{posting_id}", response_model=PostingRead)
async def update_posting(
    request: Request,
    posting_id: int,
    posting_in: PostingUpdate,
    session: AsyncSession = Depends(get_async_session)
):
    await require_finance_capability(request, session, "finance.manage")
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    before = _posting_audit_snapshot(posting)
    updated_posting = await FinanceService.update_posting(session, posting, posting_in)
    record_audit_event(
        session,
        company_id=company_id,
        action="finance.posting_updated",
        entity_type="financial_posting",
        entity_id=updated_posting.id,
        entity_label_snapshot=updated_posting.title,
        changes={
            "before": before,
            "requested": _posting_payload_for_audit(posting_in),
            "after": _posting_audit_snapshot(updated_posting),
        },
        **audit_request_context(request),
    )
    category_map = await FinanceService.get_category_map(session, company_id)
    return _map_to_schema(updated_posting, category_map)

@router.delete("/postings/{posting_id}")
async def delete_posting(
    request: Request,
    posting_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    await require_finance_capability(request, session, "finance.manage")
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    snapshot = _posting_audit_snapshot(posting)
    record_audit_event(
        session,
        company_id=company_id,
        action="finance.posting_deleted",
        entity_type="financial_posting",
        entity_id=posting_id,
        entity_label_snapshot=snapshot.get("title"),
        changes=snapshot,
        **audit_request_context(request),
    )
    await FinanceService.delete_posting(session, posting)
    return {"message": "Posting deleted successfully"}

# Posting Comments & Audit Routes

@router.get("/postings/{posting_id}/comments", response_model=List[PostingCommentRead])
async def list_posting_comments(
    request: Request,
    posting_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    comments = await FinanceService.list_comments(session, company_id, posting_id)
    return [
        PostingCommentRead(
            id=c.id,
            company_id=c.company_id,
            posting_id=c.posting_id,
            user_id=c.user_id,
            user_name=c.user_name,
            user_avatar=c.user_avatar,
            content=c.content,
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c in comments
    ]


@router.post("/postings/{posting_id}/comments", response_model=PostingCommentRead)
async def create_posting_comment(
    request: Request,
    posting_id: int,
    comment_in: PostingCommentCreate,
    session: AsyncSession = Depends(get_async_session)
):
    await require_finance_capability(request, session, "finance.manage")
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")

    user_data = getattr(request.state, "user", None) or {}
    user_id = str(user_data.get("id") or "system")
    user_name = user_data.get("name") or user_data.get("email") or "Usuário Financeiro"
    user_avatar = user_data.get("avatar") or user_data.get("image_url")

    comment = await FinanceService.create_comment(
        session,
        company_id=company_id,
        posting_id=posting_id,
        user_id=user_id,
        user_name=user_name,
        user_avatar=user_avatar,
        content=comment_in.content,
    )

    record_audit_event(
        session,
        company_id=company_id,
        action="finance.posting_comment_created",
        entity_type="financial_posting",
        entity_id=posting_id,
        entity_label_snapshot=posting.title,
        changes={"comment_id": comment.id, "content": comment.content},
        **audit_request_context(request),
    )

    return PostingCommentRead(
        id=comment.id,
        company_id=comment.company_id,
        posting_id=comment.posting_id,
        user_id=comment.user_id,
        user_name=comment.user_name,
        user_avatar=comment.user_avatar,
        content=comment.content,
        created_at=comment.created_at,
        updated_at=comment.updated_at,
    )


@router.delete("/postings/{posting_id}/comments/{comment_id}")
async def delete_posting_comment(
    request: Request,
    posting_id: int,
    comment_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    await require_finance_capability(request, session, "finance.manage")
    company_id = request.state.company["id"]
    user_data = getattr(request.state, "user", None) or {}
    user_id = str(user_data.get("id") or "")
    is_admin = bool(user_data.get("is_admin") or user_data.get("role") == "admin")

    try:
        deleted = await FinanceService.delete_comment(
            session, company_id, posting_id, comment_id, user_id=user_id, is_admin=is_admin
        )
        if not deleted:
            raise HTTPException(status_code=404, detail="Comment not found")
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))

    return {"message": "Comment deleted successfully"}


@router.get("/postings/{posting_id}/audit", response_model=List[PostingAuditItem])
async def get_posting_audit(
    request: Request,
    posting_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")

    return await FinanceService.get_posting_audit_trail(session, company_id, posting_id)


# Category Routes

@router.post("/categories", response_model=CategoryRead)
async def create_category(
    request: Request,
    category_in: CategoryCreate,
    session: AsyncSession = Depends(get_async_session)
):
    await require_finance_capability(request, session, "finance.categories_manage")
    company_id = request.state.company["id"]
    category = await CategoryService.create_category(session, category_in, company_id)
    record_audit_event(
        session,
        company_id=company_id,
        action="finance.category_created",
        entity_type="financial_category",
        entity_id=category.id,
        entity_label_snapshot=category.name,
        changes={"name": category.name, "color": category.color},
        **audit_request_context(request),
    )
    return category


@router.get("/categories", response_model=List[CategoryRead])
async def list_categories(
    request: Request,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    return await CategoryService.list_categories(session, company_id)


@router.get("/dre/subcategories", response_model=List[DRESubcategoryRead])
async def list_dre_subcategories(
    request: Request,
    session: AsyncSession = Depends(get_async_session),
):
    company_id = request.state.company["id"]
    return await FinanceService.list_dre_subcategories(session, company_id)


@router.post("/dre/subcategories", response_model=DRESubcategoryRead)
async def create_dre_subcategory(
    request: Request,
    payload: DRESubcategoryCreate,
    session: AsyncSession = Depends(get_async_session),
):
    await require_finance_capability(request, session, "finance.dre_manage")
    company_id = request.state.company["id"]
    item = await FinanceService.create_dre_subcategory(session, company_id, payload)
    record_audit_event(
        session,
        company_id=company_id,
        action="finance.dre_subcategory_created",
        entity_type="dre_subcategory",
        entity_id=item.id,
        entity_label_snapshot=item.label,
        changes=_dre_subcategory_audit_snapshot(item),
        **audit_request_context(request),
    )
    return item


@router.put("/dre/subcategories/{subcategory_id}", response_model=DRESubcategoryRead)
async def update_dre_subcategory(
    request: Request,
    subcategory_id: int,
    payload: DRESubcategoryUpdate,
    session: AsyncSession = Depends(get_async_session),
):
    await require_finance_capability(request, session, "finance.dre_manage")
    company_id = request.state.company["id"]
    item = await FinanceService.get_dre_subcategory(session, company_id, subcategory_id)
    if not item:
        raise HTTPException(status_code=404, detail="DRE subcategory not found")
    before = _dre_subcategory_audit_snapshot(item)
    updated = await FinanceService.update_dre_subcategory(session, item, payload)
    record_audit_event(
        session,
        company_id=company_id,
        action="finance.dre_subcategory_updated",
        entity_type="dre_subcategory",
        entity_id=updated.id,
        entity_label_snapshot=updated.label,
        changes={
            "before": before,
            "requested": payload.model_dump(exclude_unset=True),
            "after": _dre_subcategory_audit_snapshot(updated),
        },
        **audit_request_context(request),
    )
    return updated


@router.delete("/dre/subcategories/{subcategory_id}")
async def delete_dre_subcategory(
    request: Request,
    subcategory_id: int,
    session: AsyncSession = Depends(get_async_session),
):
    await require_finance_capability(request, session, "finance.dre_manage")
    company_id = request.state.company["id"]
    item = await FinanceService.get_dre_subcategory(session, company_id, subcategory_id)
    if not item:
        raise HTTPException(status_code=404, detail="DRE subcategory not found")
    snapshot = _dre_subcategory_audit_snapshot(item)
    record_audit_event(
        session,
        company_id=company_id,
        action="finance.dre_subcategory_deleted",
        entity_type="dre_subcategory",
        entity_id=subcategory_id,
        entity_label_snapshot=item.label,
        changes=snapshot,
        **audit_request_context(request),
    )
    await FinanceService.delete_dre_subcategory(session, item)
    return {"message": "DRE subcategory deleted successfully"}


@router.get("/categories/{category_id}", response_model=CategoryRead)
async def get_category(
    request: Request,
    category_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    category = await CategoryService.get_category(session, category_id, company_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    return category


@router.put("/categories/{category_id}", response_model=CategoryRead)
async def update_category(
    request: Request,
    category_id: int,
    category_in: CategoryUpdate,
    session: AsyncSession = Depends(get_async_session)
):
    await require_finance_capability(request, session, "finance.categories_manage")
    company_id = request.state.company["id"]
    category = await CategoryService.get_category(session, category_id, company_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    before = {"name": category.name, "color": category.color}
    updated = await CategoryService.update_category(session, category, category_in)
    record_audit_event(
        session,
        company_id=company_id,
        action="finance.category_updated",
        entity_type="financial_category",
        entity_id=updated.id,
        entity_label_snapshot=updated.name,
        changes={
            "before": before,
            "requested": category_in.model_dump(exclude_unset=True),
            "after": {"name": updated.name, "color": updated.color},
        },
        **audit_request_context(request),
    )
    return updated


@router.delete("/categories/{category_id}")
async def delete_category(
    request: Request,
    category_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    await require_finance_capability(request, session, "finance.categories_manage")
    company_id = request.state.company["id"]
    category = await CategoryService.get_category(session, category_id, company_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    snapshot = {"name": category.name, "color": category.color}
    record_audit_event(
        session,
        company_id=company_id,
        action="finance.category_deleted",
        entity_type="financial_category",
        entity_id=category_id,
        entity_label_snapshot=snapshot["name"],
        changes=snapshot,
        **audit_request_context(request),
    )
    await CategoryService.delete_category(session, category)
    return {"message": "Category deleted successfully"}



# DRE Endpoints

@router.get("/dre", response_model=DREResponse)
async def get_dre(
    request: Request,
    year: Optional[int] = None,
    month: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    taxes_mode: str = "auto",
    exclude_air_fryer: bool = False,
    session: AsyncSession = Depends(get_async_session),
):
    """
    DRE (income statement) with support for both monthly and custom date ranges.
    Example: GET /finance/dre?year=2025&month=12&taxes_mode=auto
    Example: GET /finance/dre?start_date=2024-04-01&end_date=2024-04-07
    taxes_mode: "auto" | "estimated" | "actual"
    """
    company_id = request.state.company["id"]
    if month is not None and not (1 <= month <= 12):
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="month must be between 1 and 12")
    
    if taxes_mode not in ("auto", "estimated", "actual"):
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="taxes_mode must be 'auto', 'estimated', or 'actual'")
    
    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    return await DREService.get_dre(
        session, company_id, year, month, start_date, end_date, taxes_mode, apply_exclusion
    )


@router.get("/dre/comparative", response_model=DREComparativeResponse)
async def get_dre_comparative(
    request: Request,
    year: int,
    month_start: int = 1,
    month_end: int = 12,
    taxes_mode: str = "auto",
    exclude_air_fryer: bool = False,
    session: AsyncSession = Depends(get_async_session),
):
    """
    Multi-month comparative DRE.
    Example: GET /finance/dre/comparative?year=2025&month_start=1&month_end=12&taxes_mode=auto
    taxes_mode: "auto" | "estimated" | "actual"
    """
    company_id = request.state.company["id"]
    from fastapi import HTTPException
    if not (1 <= month_start <= 12) or not (1 <= month_end <= 12):
        raise HTTPException(status_code=400, detail="month_start and month_end must be between 1 and 12")
    if month_start > month_end:
        raise HTTPException(status_code=400, detail="month_start must be <= month_end")
    if taxes_mode not in ("auto", "estimated", "actual"):
        raise HTTPException(status_code=400, detail="taxes_mode must be 'auto', 'estimated', or 'actual'")
    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    return await DREService.get_dre_comparative(session, company_id, year, month_start, month_end, taxes_mode, apply_exclusion)


# ---------------------------------------------------------------------------
# DRE Period Closing & Approval Lifecycle Endpoints
# ---------------------------------------------------------------------------

@router.get("/dre/periods", response_model=List[DREYearSummaryItem])
async def list_dre_periods(
    request: Request,
    year: int = Query(default=2026),
    session: AsyncSession = Depends(get_async_session),
):
    """List DRE closing and approval summary for each month of the given year."""
    await require_finance_capability(request, session, "finance.view")
    company_id = request.state.company["id"]
    return await DREService.list_year_closings(session, company_id, year)


@router.get("/dre/periods/{year}/{month}", response_model=DREPeriodClosingResponse)
async def get_dre_period_closing(
    request: Request,
    year: int,
    month: int,
    session: AsyncSession = Depends(get_async_session),
):
    """Get the current closing status, review history and snapshots for a month."""
    await require_finance_capability(request, session, "finance.view")
    company_id = request.state.company["id"]
    if not (1 <= month <= 12):
        raise HTTPException(status_code=400, detail="Mês inválido (1-12).")
    closing = await DREService.get_period_closing(session, company_id, year, month)
    if not closing:
        return DREPeriodClosingResponse(
            company_id=company_id,
            year=year,
            month=month,
            status="draft",
        )
    return closing


@router.post("/dre/periods/{year}/{month}/submit-review", response_model=DREPeriodClosingResponse)
async def submit_dre_for_review(
    request: Request,
    year: int,
    month: int,
    payload: Optional[DRESubmitReviewRequest] = None,
    exclude_air_fryer: bool = False,
    session: AsyncSession = Depends(get_async_session),
):
    """Submit a prepared monthly DRE for supervisory review."""
    actor = await require_finance_capability(request, session, "finance.manage")
    company_id = request.state.company["id"]
    if not (1 <= month <= 12):
        raise HTTPException(status_code=400, detail="Mês inválido (1-12).")

    current_user = get_current_user(request)
    actor_id = str(current_user.get("id") or actor.get("id") or "")
    actor_name = current_user.get("name") or current_user.get("full_name") or current_user.get("email") or "Executor Financeiro"

    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    try:
        closing = await DREService.submit_for_review(
            session,
            company_id,
            year,
            month,
            actor_id=actor_id,
            actor_name=actor_name,
            notes=payload.notes if payload else None,
            exclude_air_fryer=apply_exclusion,
        )
        record_audit_event(
            session,
            company_id=company_id,
            action="finance.dre_review_submitted",
            entity_type="dre_period_closing",
            entity_id=closing.id,
            entity_label_snapshot=f"DRE {month:02d}/{year}",
            changes={
                "status": closing.status,
                "net_revenue": str(closing.net_revenue_snapshot),
                "net_profit": str(closing.net_profit_snapshot),
                "notes": payload.notes if payload else None,
            },
            **audit_request_context(request),
        )
        return closing
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/dre/periods/{year}/{month}/decide", response_model=DREPeriodClosingResponse)
async def decide_dre_review(
    request: Request,
    year: int,
    month: int,
    payload: DREReviewDecisionRequest,
    session: AsyncSession = Depends(get_async_session),
):
    """Approve, request adjustments or reopen a monthly DRE through supervisory authority."""
    actor = await require_finance_capability(request, session, "finance.approve")
    company_id = request.state.company["id"]
    if not (1 <= month <= 12):
        raise HTTPException(status_code=400, detail="Mês inválido (1-12).")

    current_user = get_current_user(request)
    actor_id = str(current_user.get("id") or actor.get("id") or "")
    actor_name = current_user.get("name") or current_user.get("full_name") or current_user.get("email") or "Supervisor Financeiro"
    is_admin = bool(actor.get("role") in {"admin", "administrator", "administrador"} or current_user.get("is_superuser"))

    try:
        closing = await DREService.decide_review(
            session,
            company_id,
            year,
            month,
            decision=payload.decision,
            notes=payload.notes,
            actor_id=actor_id,
            actor_name=actor_name,
            is_admin=is_admin,
        )
        record_audit_event(
            session,
            company_id=company_id,
            action=f"finance.dre_review_{payload.decision}",
            entity_type="dre_period_closing",
            entity_id=closing.id,
            entity_label_snapshot=f"DRE {month:02d}/{year}",
            changes={
                "decision": payload.decision,
                "status": closing.status,
                "notes": payload.notes,
            },
            **audit_request_context(request),
        )
        return closing
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/dre/periods/{year}/{month}/present", response_model=DREPeriodClosingResponse)
async def present_dre(
    request: Request,
    year: int,
    month: int,
    payload: Optional[DREPresentRequest] = None,
    session: AsyncSession = Depends(get_async_session),
):
    """Mark an approved monthly DRE as officially presented."""
    actor = await require_finance_capability(request, session, "finance.approve")
    company_id = request.state.company["id"]
    if not (1 <= month <= 12):
        raise HTTPException(status_code=400, detail="Mês inválido (1-12).")

    current_user = get_current_user(request)
    actor_id = str(current_user.get("id") or actor.get("id") or "")
    actor_name = current_user.get("name") or current_user.get("full_name") or current_user.get("email") or "Gerente Financeiro"

    try:
        closing = await DREService.mark_as_presented(
            session,
            company_id,
            year,
            month,
            actor_id=actor_id,
            actor_name=actor_name,
            notes=payload.notes if payload else None,
        )
        record_audit_event(
            session,
            company_id=company_id,
            action="finance.dre_presented",
            entity_type="dre_period_closing",
            entity_id=closing.id,
            entity_label_snapshot=f"DRE {month:02d}/{year}",
            changes={
                "status": closing.status,
                "presented_at": closing.presented_at.isoformat() if closing.presented_at else None,
                "notes": payload.notes if payload else None,
            },
            **audit_request_context(request),
        )
        return closing
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))




@router.post("/upload", response_model=Attachment)
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_async_session),
):
    await require_finance_capability(request, session, "finance.manage")
    company_id = request.state.company["id"]
    
    # M4: Validation
    MAX_SIZE = 5 * 1024 * 1024 # 5MB
    ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}
    
    ext = Path(file.filename).suffix.lower() if file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400, 
            detail=f"Extensão não permitida. Use: {', '.join(ALLOWED_EXTENSIONS)}"
        )
    
    # M2: Isolate by company
    company_dir = UPLOAD_DIR / str(company_id)
    company_dir.mkdir(parents=True, exist_ok=True)
    
    timestamp = int(utcnow().timestamp())
    safe_filename = file.filename or "upload"
    filename = f"{timestamp}_{safe_filename}"
    file_path = company_dir / filename
    
    content_bytes = await file.read()
    if len(content_bytes) > MAX_SIZE:
        raise HTTPException(status_code=400, detail="Arquivo muito grande (máx 5MB)")

    with open(file_path, "wb") as buffer:
        buffer.write(content_bytes)

    return Attachment(
        name=safe_filename,
        url=f"{settings.API_V1_STR}/finance/uploads/{company_id}/{filename}"
    )


@router.post("/parse-boleto", response_model=BoletoParseResponse)
@router.post("/boletos/parse", response_model=BoletoParseResponse)
async def parse_boleto(
    request: Request,
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_async_session),
):
    await require_finance_capability(request, session, "finance.boleto_parse")
    company_id = request.state.company["id"]

    MAX_SIZE = 5 * 1024 * 1024  # 5MB
    ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}

    ext = Path(file.filename).suffix.lower() if file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Extensão não permitida. Use: {', '.join(ALLOWED_EXTENSIONS)}"
        )

    company_dir = UPLOAD_DIR / str(company_id)
    company_dir.mkdir(parents=True, exist_ok=True)

    timestamp = int(utcnow().timestamp())
    safe_filename = file.filename or "upload"
    filename = f"{timestamp}_{safe_filename}"
    file_path = company_dir / filename

    content_bytes = bytearray()
    size = 0
    with open(file_path, "wb") as buffer:
        while chunk := await file.read(8192):
            size += len(chunk)
            if size > MAX_SIZE:
                buffer.close()
                file_path.unlink()
                raise HTTPException(status_code=400, detail="Arquivo muito grande (máx 5MB)")
            buffer.write(chunk)
            content_bytes.extend(chunk)

    attachment = Attachment(
        name=safe_filename,
        url=f"{settings.API_V1_STR}/finance/uploads/{company_id}/{filename}"
    )

    parsed_boleto_dict = None
    if ext == ".pdf":
        try:
            parsed_boleto_dict = extrair_dados_boleto_de_pdf(bytes(content_bytes))
        except Exception:
            parsed_boleto_dict = None
    elif ext in {".png", ".jpg", ".jpeg"}:
        try:
            parsed_boleto_dict = extrair_dados_boleto_de_imagem(bytes(content_bytes))
        except Exception:
            parsed_boleto_dict = None

    if parsed_boleto_dict:
        boleto_data = BoletoData(
            type=parsed_boleto_dict["type"],
            barcode=parsed_boleto_dict["barcode"],
            barcode_formatted=parsed_boleto_dict["barcode_formatted"],
            barcode_44=parsed_boleto_dict.get("barcode_44"),
            bank_code=parsed_boleto_dict.get("bank_code"),
            bank_name=parsed_boleto_dict.get("bank_name"),
            due_date=date.fromisoformat(parsed_boleto_dict["due_date"]) if parsed_boleto_dict.get("due_date") else None,
            amount=Decimal(str(parsed_boleto_dict.get("amount", 0.0))),
            beneficiary=parsed_boleto_dict.get("beneficiary"),
            cnpj=parsed_boleto_dict.get("cnpj"),
            payer_name=parsed_boleto_dict.get("payer_name"),
            payer_cnpj=parsed_boleto_dict.get("payer_cnpj"),
            is_valid=parsed_boleto_dict.get("is_valid", True),
        )
        return BoletoParseResponse(
            success=True,
            message="Boleto identificado e decodificado com sucesso.",
            attachment=attachment,
            boleto=boleto_data,
        )

    return BoletoParseResponse(
        success=True,
        message="Arquivo anexado com sucesso (nenhum código de barras identificado automaticamente).",
        attachment=attachment,
        boleto=None,
    )


@router.get("/uploads/{company_id}/{filename}")
async def get_uploaded_file(company_id: int, filename: str, request: Request):
    # Security check: User must be in that company
    user_company_id = request.state.company["id"]
    if user_company_id != company_id:
        raise HTTPException(status_code=403, detail="Acesso negado a este arquivo")
        
    file_path = UPLOAD_DIR / str(company_id) / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)
