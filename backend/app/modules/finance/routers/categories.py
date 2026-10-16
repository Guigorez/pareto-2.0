from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.audit.service import audit_request_context, record_audit_event

from ..access import require_finance_capability
from ..schemas import (
    CategoryCreate,
    CategoryRead,
    CategoryUpdate,
    DRESubcategoryCreate,
    DRESubcategoryRead,
    DRESubcategoryUpdate,
)
from ..services import CategoryService, FinanceService

router = APIRouter()


def _dre_subcategory_audit_snapshot(item) -> dict:
    return {
        "code": item.code,
        "label": item.label,
        "block": item.block,
        "sort_order": item.sort_order,
        "is_active": item.is_active,
    }


# Category Routes

@router.post("/categories", response_model=CategoryRead)
async def create_category(
    request: Request,
    category_in: CategoryCreate,
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
):
    company_id = request.state.company["id"]
    return await CategoryService.list_categories(session, company_id)


@router.get("/categories/{category_id}", response_model=CategoryRead)
async def get_category(
    request: Request,
    category_id: int,
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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
    session: AsyncSession = Depends(get_async_session),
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


# DRE Subcategory Routes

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
