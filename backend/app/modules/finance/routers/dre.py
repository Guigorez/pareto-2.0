from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_user, get_tenant_db as get_async_session
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.sales.product_filters import is_animoshop_company

from ..access import require_finance_capability
from ..dre_schemas import (
    DREComparativeResponse,
    DREPeriodClosingResponse,
    DREPresentRequest,
    DREResponse,
    DREReviewDecisionRequest,
    DRESubmitReviewRequest,
    DREYearSummaryItem,
)
from ..dre_service import DREService

router = APIRouter()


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
        raise HTTPException(status_code=400, detail="month must be between 1 and 12")

    if taxes_mode not in ("auto", "estimated", "actual"):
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
    if not (1 <= month_start <= 12) or not (1 <= month_end <= 12):
        raise HTTPException(status_code=400, detail="month_start and month_end must be between 1 and 12")
    if month_start > month_end:
        raise HTTPException(status_code=400, detail="month_start must be <= month_end")
    if taxes_mode not in ("auto", "estimated", "actual"):
        raise HTTPException(status_code=400, detail="taxes_mode must be 'auto', 'estimated', or 'actual'")
    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    return await DREService.get_dre_comparative(
        session, company_id, year, month_start, month_end, taxes_mode, apply_exclusion
    )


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
