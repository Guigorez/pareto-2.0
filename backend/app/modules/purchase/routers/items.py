from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.purchase import service
from app.modules.purchase.access import require_procurement_capability
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
from app.modules.purchase.schemas import (
    PurchaseItemCreate,
    PurchaseItemResponse,
    PurchaseItemUpdate,
)

router = APIRouter(tags=["Purchase Operation Items"])


def _operation_item_audit_snapshot(item) -> dict:
    return {
        "product_name": item.product_name,
        "product_code": item.product_code,
        "product_sku": item.product_sku,
        "ncm_code": item.ncm_code,
        "quantity": item.quantity,
        "unit_fob": item.unit_fob,
        "operation_id": item.operation_id,
        "order_id": item.order_id,
    }


@router.post("/{operation_id}/items", response_model=PurchaseItemResponse)
async def add_operation_item(
    request: Request,
    operation_id: int,
    item: PurchaseItemCreate,
    db: AsyncSession = Depends(get_async_session),
):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")

    # Verify operation
    op_res = await db.execute(
        select(ImportOperation).where(
            ImportOperation.id == operation_id,
            ImportOperation.company_id == company["id"],
        )
    )
    if not op_res.scalars().first():
        raise HTTPException(status_code=404, detail="Operation not found")

    item.operation_id = operation_id
    item.order_id = None
    new_item = await service.create_purchase_item(db, item, company["id"])

    stmt = select(PurchaseItem).where(
        PurchaseItem.id == new_item.id,
        PurchaseItem.company_id == company["id"],
    ).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    created = res.scalars().first()
    record_audit_event(
        db,
        company_id=company["id"],
        action="purchase.item_created",
        entity_type="purchase_item",
        entity_id=created.id,
        entity_label_snapshot=created.product_name,
        changes=_operation_item_audit_snapshot(created),
        **audit_request_context(request),
    )
    return created


@router.patch("/{operation_id}/items/{item_id}", response_model=PurchaseItemResponse)
async def update_operation_item(
    request: Request,
    operation_id: int,
    item_id: int,
    item_update: PurchaseItemUpdate,
    db: AsyncSession = Depends(get_async_session),
):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")

    op_res = await db.execute(
        select(ImportOperation).where(
            ImportOperation.id == operation_id,
            ImportOperation.company_id == company["id"],
        )
    )
    if not op_res.scalars().first():
        raise HTTPException(status_code=404, detail="Operation not found")
    item_res = await db.execute(
        select(PurchaseItem)
        .outerjoin(PurchaseOrder, PurchaseItem.order_id == PurchaseOrder.id)
        .where(
            PurchaseItem.id == item_id,
            PurchaseItem.company_id == company["id"],
            or_(
                PurchaseItem.operation_id == operation_id,
                PurchaseOrder.operation_id == operation_id,
            ),
        )
    )
    existing = item_res.scalars().first()
    if not existing:
        raise HTTPException(status_code=404, detail="Item not found")
    before = _operation_item_audit_snapshot(existing)
    updated = await service.update_purchase_item(
        db, item_id, item_update, operation_id=operation_id
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Item not found")

    stmt = select(PurchaseItem).where(
        PurchaseItem.id == item_id,
        PurchaseItem.company_id == company["id"],
    ).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    updated_item = res.scalars().first()
    record_audit_event(
        db,
        company_id=company["id"],
        action="purchase.item_updated",
        entity_type="purchase_item",
        entity_id=item_id,
        entity_label_snapshot=updated_item.product_name,
        changes={
            "before": before,
            "requested": item_update.model_dump(
                exclude_unset=True, exclude={"variants"}
            ),
            "after": _operation_item_audit_snapshot(updated_item),
        },
        **audit_request_context(request),
    )
    return updated_item


@router.delete("/{operation_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_operation_item(
    request: Request,
    operation_id: int,
    item_id: int,
    keep_in_catalog: bool = False,
    db: AsyncSession = Depends(get_async_session),
):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")

    op_res = await db.execute(
        select(ImportOperation).where(
            ImportOperation.id == operation_id,
            ImportOperation.company_id == company["id"],
        )
    )
    if not op_res.scalars().first():
        raise HTTPException(status_code=404, detail="Operation not found")
    item_res = await db.execute(
        select(PurchaseItem)
        .outerjoin(PurchaseOrder, PurchaseItem.order_id == PurchaseOrder.id)
        .where(
            PurchaseItem.id == item_id,
            PurchaseItem.company_id == company["id"],
            or_(
                PurchaseItem.operation_id == operation_id,
                PurchaseOrder.operation_id == operation_id,
            ),
        )
    )
    item = item_res.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    snapshot = _operation_item_audit_snapshot(item)
    record_audit_event(
        db,
        company_id=company["id"],
        action=(
            "purchase.item_detached_from_operation"
            if keep_in_catalog
            else "purchase.item_deleted"
        ),
        entity_type="purchase_item",
        entity_id=item_id,
        entity_label_snapshot=item.product_name,
        changes={**snapshot, "keep_in_catalog": keep_in_catalog},
        **audit_request_context(request),
    )
    deleted = await service.delete_purchase_item(
        db, item_id, operation_id=operation_id, keep_in_catalog=keep_in_catalog
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Item not found")
    return None
