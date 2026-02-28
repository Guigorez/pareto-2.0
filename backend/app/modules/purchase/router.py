
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from app.core.database import get_async_session

from app.modules.purchase import service
from app.modules.purchase.schemas import (
    NcmTaxCreate, NcmTaxUpdate, NcmTaxResponse,
    ImportCostCreate, ImportCostUpdate, ImportCostResponse,
    SiscomexTaxResponse,
    PurchaseOrderCreate, PurchaseOrderUpdate, PurchaseOrderResponse,
    PurchaseItemCreate, PurchaseItemUpdate, PurchaseItemResponse
)

router = APIRouter()

# =============================================================================
# NCM TAX ENDPOINTS
# =============================================================================

@router.get("/ncms", response_model=List[NcmTaxResponse])
async def list_ncms(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_async_session)
):
    return await service.get_all_ncms(db, offset, limit)

@router.post("/ncms", response_model=NcmTaxResponse, status_code=status.HTTP_201_CREATED)
async def create_ncm(ncm: NcmTaxCreate, db: AsyncSession = Depends(get_async_session)):
    existing = await service.get_ncm_tax_by_code(db, ncm.ncm_code)
    if existing:
        raise HTTPException(status_code=400, detail="NCM code already exists")
    return await service.create_ncm_tax(db, ncm)

@router.put("/ncms/{ncm_code}", response_model=NcmTaxResponse)
async def update_ncm(ncm_code: str, ncm: NcmTaxUpdate, db: AsyncSession = Depends(get_async_session)):
    updated = await service.update_ncm_tax(db, ncm_code, ncm)
    if not updated:
        raise HTTPException(status_code=404, detail="NCM not found")
    return updated

@router.delete("/ncms/{ncm_code}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_ncm(ncm_code: str, db: AsyncSession = Depends(get_async_session)):
    deleted = await service.delete_ncm_tax(db, ncm_code)
    if not deleted:
        raise HTTPException(status_code=404, detail="NCM not found")
    return None

# =============================================================================
# IMPORT COST ENDPOINTS
# =============================================================================

@router.get("/costs", response_model=List[ImportCostResponse])
async def list_costs(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_async_session)
):
    return await service.get_import_costs(db, offset, limit)

@router.put("/costs/{cost_id}", response_model=ImportCostResponse)
async def update_cost(cost_id: int, cost: ImportCostUpdate, db: AsyncSession = Depends(get_async_session)):
    updated = await service.update_import_cost(db, cost_id, cost)
    if not updated:
        raise HTTPException(status_code=404, detail="Cost not found")
    return updated

@router.get("/siscomex-fees", response_model=List[SiscomexTaxResponse])
async def list_siscomex_fees(db: AsyncSession = Depends(get_async_session)):
    return await service.get_siscomex_fees(db)

# =============================================================================
# PURCHASE ORDER ENDPOINTS
# =============================================================================

@router.get("/orders", response_model=List[PurchaseOrderResponse])
async def list_orders(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_async_session)
):
    from sqlalchemy import select
    from app.modules.purchase.models import PurchaseOrder
    result = await db.execute(
        select(PurchaseOrder)
        .options(selectinload(PurchaseOrder.items))
        .offset(offset).limit(limit)
    )
    return result.scalars().all()

@router.post("/orders", response_model=PurchaseOrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(order: PurchaseOrderCreate, db: AsyncSession = Depends(get_async_session)):
    return await service.create_order(db, order)

@router.get("/orders/{order_id}", response_model=PurchaseOrderResponse)
async def get_order(order_id: int, db: AsyncSession = Depends(get_async_session)):
    order = await service.get_order(db, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    # Recalculate on read to ensure fresh values? Or rely on stored?
    # Ideally recalc only on write.
    return order

@router.put("/orders/{order_id}", response_model=PurchaseOrderResponse)
async def update_order(order_id: int, order: PurchaseOrderUpdate, db: AsyncSession = Depends(get_async_session)):
    updated = await service.update_order(db, order_id, order)
    if not updated:
        raise HTTPException(status_code=404, detail="Order not found")
    return updated

@router.delete("/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_order(order_id: int, db: AsyncSession = Depends(get_async_session)):
    deleted = await service.delete_order(db, order_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Order not found")
    return None

@router.post("/orders/{order_id}/recalculate", response_model=PurchaseOrderResponse)
async def recalculate_order(order_id: int, db: AsyncSession = Depends(get_async_session)):
    order = await service.recalculate_order(db, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order

#Item Management
@router.post("/orders/{order_id}/items", response_model=PurchaseItemResponse)
async def add_item(order_id: int, item: PurchaseItemCreate, db: AsyncSession = Depends(get_async_session)):
    # Ensure item.order_id matches path
    item.order_id = order_id # Force override
    new_item = await service.create_purchase_item(db, item)
    return new_item

@router.patch("/orders/{order_id}/items/{item_id}", response_model=PurchaseItemResponse)
async def update_item(order_id: int, item_id: int, item: PurchaseItemUpdate, db: AsyncSession = Depends(get_async_session)):
    updated = await service.update_purchase_item(db, order_id, item_id, item)
    if not updated:
        raise HTTPException(status_code=404, detail="Item not found")
    return updated

@router.delete("/orders/{order_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(order_id: int, item_id: int, db: AsyncSession = Depends(get_async_session)):
    deleted = await service.delete_purchase_item(db, order_id, item_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Item not found")
    return None
