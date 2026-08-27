
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status, Request, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.purchase import service
from app.modules.purchase.schemas import (
    ImportCostResponse,
    ImportCostUpdate,
    NcmTaxCreate,
    NcmTaxResponse,
    NcmTaxUpdate,
    PurchaseItemCreate,
    PurchaseItemResponse,
    PurchaseItemUpdate,
    PurchaseOrderCreate,
    PurchaseOrderResponse,
    PurchaseOrderUpdate,
    SiscomexTaxResponse,
)

router = APIRouter()

# =============================================================================
# NCM TAX ENDPOINTS
# =============================================================================

@router.get("/ncms", response_model=List[NcmTaxResponse])
async def list_ncms(db: AsyncSession = Depends(get_async_session)):
    return await service.get_all_ncms(db)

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
async def list_costs(db: AsyncSession = Depends(get_async_session)):
    return await service.get_import_costs(db)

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
async def list_orders(request: Request, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    company_id = company["id"]
    from sqlalchemy import select

    from app.modules.purchase.models import PurchaseOrder, PurchaseItem, ImportOperation
    result = await db.execute(
        select(PurchaseOrder)
        .join(ImportOperation, PurchaseOrder.operation_id == ImportOperation.id)
        .where(ImportOperation.company_id == company_id)
        .options(
            selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants)
        )
    )
    return result.scalars().all()

@router.post("/orders", response_model=PurchaseOrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(request: Request, order: PurchaseOrderCreate, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    company_id = company["id"]
    from app.modules.purchase.models import ImportOperation
    from sqlalchemy import select
    
    if order.operation_id:
        op_res = await db.execute(select(ImportOperation).where(ImportOperation.id == order.operation_id, ImportOperation.company_id == company_id))
        if not op_res.scalars().first():
            raise HTTPException(status_code=404, detail="Operation not found or access denied")
            
    return await service.create_order(db, order, company_id)

async def _verify_order(db: AsyncSession, order_id: int, company_id: int):
    from sqlalchemy import select
    from app.modules.purchase.models import PurchaseOrder, ImportOperation
    stmt = select(PurchaseOrder).join(ImportOperation, PurchaseOrder.operation_id == ImportOperation.id).where(PurchaseOrder.id == order_id, ImportOperation.company_id == company_id)
    res = await db.execute(stmt)
    order = res.scalars().first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found or access denied")
    return order


@router.get("/orders/{order_id}", response_model=PurchaseOrderResponse)
async def get_order(request: Request, order_id: int, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    order = await service.get_order(db, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order

@router.put("/orders/{order_id}", response_model=PurchaseOrderResponse)
async def update_order(request: Request, order_id: int, order: PurchaseOrderUpdate, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    updated = await service.update_order(db, order_id, order)
    if not updated:
        raise HTTPException(status_code=404, detail="Order not found")
    return updated

@router.delete("/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_order(request: Request, order_id: int, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    deleted = await service.delete_order(db, order_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Order not found")
    return None

@router.post("/orders/{order_id}/recalculate", response_model=PurchaseOrderResponse)
async def recalculate_order(request: Request, order_id: int, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    order = await service.recalculate_order(db, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order

#Item Management
@router.post("/orders/{order_id}/items", response_model=PurchaseItemResponse)
async def add_item(request: Request, order_id: int, item: PurchaseItemCreate, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    item.order_id = order_id # Force override
    new_item = await service.create_purchase_item(db, item, company["id"])
    
    from sqlalchemy import select
    from app.modules.purchase.models import PurchaseItem
    stmt = select(PurchaseItem).where(PurchaseItem.id == new_item.id).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    return res.scalars().first()

@router.patch("/orders/{order_id}/items/{item_id}", response_model=PurchaseItemResponse)
async def update_item(request: Request, order_id: int, item_id: int, item: PurchaseItemUpdate, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    updated = await service.update_purchase_item(db, order_id, item_id, item)
    if not updated:
        raise HTTPException(status_code=404, detail="Item not found")
    return updated


@router.delete("/orders/{order_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(request: Request, order_id: int, item_id: int, keep_in_catalog: bool = False, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    deleted = await service.delete_purchase_item(db, order_id, item_id, keep_in_catalog=keep_in_catalog)
    if not deleted:
        raise HTTPException(status_code=404, detail="Item not found")
    return None

# =============================================================================
# PRODUCT CATALOG ENDPOINTS
# =============================================================================

@router.get("/products/catalog", response_model=List[PurchaseItemResponse])
async def get_product_catalog(request: Request, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    company_id = company["id"]
    return await service.get_product_catalog(db, company_id)

@router.post("/products/catalog", response_model=PurchaseItemResponse, status_code=status.HTTP_201_CREATED)
async def add_product_to_catalog(request: Request, item: PurchaseItemCreate, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    item.order_id = None  # catalog item, not tied to any order
    new_item = await service.create_purchase_item(db, item, company["id"])
    
    from sqlalchemy import select
    from app.modules.purchase.models import PurchaseItem
    stmt = select(PurchaseItem).where(PurchaseItem.id == new_item.id).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    return res.scalars().first()

@router.put("/products/catalog/{item_id}", response_model=PurchaseItemResponse)
async def update_catalog_item(request: Request, item_id: int, item_data: PurchaseItemUpdate, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    updated = await service.update_catalog_item(db, item_id, item_data, company["id"])
    if not updated:
        raise HTTPException(status_code=404, detail="Item do catálogo não encontrado")
    return updated

@router.delete("/products/catalog/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_catalog_item(request: Request, item_id: int, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    deleted = await service.delete_catalog_item(db, item_id, company["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="Item do catálogo não encontrado")
    return None

from app.modules.purchase.sync_service import sync_operations_to_sop
from app.modules.purchase.schemas import SyncToSOPRequest

@router.post("/sync-to-sop")
async def sync_to_sop(
    request: Request,
    payload: SyncToSOPRequest,
    db: AsyncSession = Depends(get_async_session)
):
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    
    result = await sync_operations_to_sop(
        session=db,
        company_id=company["id"],
        operation_ids=payload.operation_ids,
        mode=payload.mode
    )
    return result


from app.modules.purchase.pdf_extractor import extract_import_costs_from_pdf

@router.post("/operations/extract-pdf")
async def extract_pdf(request: Request, file: UploadFile = File(...)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    
    if not file.filename.endswith(".pdf"):
        raise HTTPException(status_code=400, detail="O arquivo deve ser um PDF")
        
    contents = await file.read()
    try:
        data = extract_import_costs_from_pdf(contents)
        return {"status": "success", "data": data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro na extração: {str(e)}")
