import json
from datetime import date
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.audit.service import audit_request_context, record_audit_event

from ..access import require_finance_capability
from ..models import FinancialPosting, PostingStatus, PostingType
from ..schemas import (
    Attachment,
    PostingAuditItem,
    PostingCommentCreate,
    PostingCommentRead,
    PostingCreate,
    PostingRead,
    PostingUpdate,
)
from ..services import FinanceService

router = APIRouter()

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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
):
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")

    return await FinanceService.get_posting_audit_trail(session, company_id, posting_id)
