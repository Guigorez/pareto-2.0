import os
import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status, Request, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.company import Company
from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.purchase.access import require_procurement_capability
from app.modules.audit.service import audit_request_context, record_audit_event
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


def _purchase_order_audit_snapshot(order) -> dict:
    return {
        "name": order.name,
        "status": order.status,
        "supplier": order.supplier,
        "container_type": order.container_type,
        "exchange_rate": order.exchange_rate,
        "operation_id": order.operation_id,
    }


def _purchase_item_audit_snapshot(item) -> dict:
    return {
        "product_name": item.product_name,
        "product_code": item.product_code,
        "product_sku": item.product_sku,
        "ncm_code": item.ncm_code,
        "supplier": item.supplier,
        "exporter": item.exporter,
        "quantity": item.quantity,
        "unit_fob": item.unit_fob,
        "unit_exw": item.unit_exw,
        "sale_price": item.sale_price,
        "voltage_mode": item.voltage_mode,
        "order_id": item.order_id,
        "operation_id": item.operation_id,
    }


def _ncm_audit_snapshot(ncm) -> dict:
    return {
        "ncm_code": ncm.ncm_code,
        "ii_rate": ncm.ii_rate,
        "ipi_rate": ncm.ipi_rate,
        "pis_rate": ncm.pis_rate,
        "cofins_rate": ncm.cofins_rate,
        "icms_rate": ncm.icms_rate,
    }


def _import_cost_audit_snapshot(cost) -> dict:
    return {
        "name": cost.name,
        "value": cost.value,
        "is_percentage": cost.is_percentage,
        "currency": cost.currency,
    }


# =============================================================================
# NCM TAX ENDPOINTS
# =============================================================================

@router.get("/ncms", response_model=List[NcmTaxResponse])
async def list_ncms(request: Request, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    return await service.get_all_ncms(db, company["id"])

@router.post("/ncms", response_model=NcmTaxResponse, status_code=status.HTTP_201_CREATED)
async def create_ncm(request: Request, ncm: NcmTaxCreate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.taxes_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    company_id = company["id"]
    existing = await service.get_ncm_tax_by_code(db, ncm.ncm_code, company_id)
    if existing:
        raise HTTPException(status_code=400, detail="Código NCM já cadastrado nesta empresa")
    created = await service.create_ncm_tax(db, ncm, company_id)
    record_audit_event(
        db,
        company_id=company_id,
        action="purchase.ncm_created",
        entity_type="ncm_tax",
        entity_id=created.ncm_code,
        entity_label_snapshot=created.ncm_code,
        changes=_ncm_audit_snapshot(created),
        **audit_request_context(request),
    )
    return created

@router.put("/ncms/{ncm_code}", response_model=NcmTaxResponse)
async def update_ncm(request: Request, ncm_code: str, ncm: NcmTaxUpdate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.taxes_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    company_id = company["id"]
    existing = await service.get_ncm_tax_by_code(db, ncm_code, company_id)
    if not existing:
        raise HTTPException(status_code=404, detail="NCM não encontrado")
    if ncm.ncm_code and ncm.ncm_code != ncm_code:
        conflict = await service.get_ncm_tax_by_code(db, ncm.ncm_code, company_id)
        if conflict:
            raise HTTPException(status_code=400, detail="Código NCM já cadastrado nesta empresa")
    before = _ncm_audit_snapshot(existing)
    updated = await service.update_ncm_tax(db, ncm_code, ncm, company_id)
    if not updated:
        raise HTTPException(status_code=404, detail="NCM não encontrado")
    record_audit_event(
        db,
        company_id=company_id,
        action="purchase.ncm_updated",
        entity_type="ncm_tax",
        entity_id=updated.ncm_code,
        entity_label_snapshot=updated.ncm_code,
        changes={
            "before": before,
            "requested": ncm.model_dump(exclude_unset=True),
            "after": _ncm_audit_snapshot(updated),
        },
        **audit_request_context(request),
    )
    return updated

@router.delete("/ncms/{ncm_code}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_ncm(request: Request, ncm_code: str, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.taxes_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    company_id = company["id"]
    existing = await service.get_ncm_tax_by_code(db, ncm_code, company_id)
    if not existing:
        raise HTTPException(status_code=404, detail="NCM não encontrado")
    snapshot = _ncm_audit_snapshot(existing)
    record_audit_event(
        db,
        company_id=company_id,
        action="purchase.ncm_deleted",
        entity_type="ncm_tax",
        entity_id=ncm_code,
        entity_label_snapshot=ncm_code,
        changes=snapshot,
        **audit_request_context(request),
    )
    deleted = await service.delete_ncm_tax(db, ncm_code, company_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="NCM não encontrado")
    return None

# =============================================================================
# IMPORT COST ENDPOINTS
# =============================================================================

@router.get("/costs", response_model=List[ImportCostResponse])
async def list_costs(db: AsyncSession = Depends(get_async_session)):
    return await service.get_import_costs(db)

@router.put("/costs/{cost_id}", response_model=ImportCostResponse)
async def update_cost(request: Request, cost_id: int, cost: ImportCostUpdate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.taxes_manage")
    from app.modules.purchase.models import ImportCost
    from sqlalchemy import select

    existing_result = await db.execute(select(ImportCost).where(ImportCost.id == cost_id))
    existing = existing_result.scalars().first()
    if not existing:
        raise HTTPException(status_code=404, detail="Cost not found")
    before = _import_cost_audit_snapshot(existing)
    updated = await service.update_import_cost(db, cost_id, cost)
    if not updated:
        raise HTTPException(status_code=404, detail="Cost not found")
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.import_cost_updated",
        entity_type="import_cost",
        entity_id=updated.id,
        entity_label_snapshot=updated.name,
        changes={
            "before": before,
            "requested": cost.model_dump(exclude_unset=True),
            "after": _import_cost_audit_snapshot(updated),
        },
        **audit_request_context(request),
    )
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
    await require_procurement_capability(request, db, "procurement.orders_manage")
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
            
    created = await service.create_order(db, order, company_id)
    record_audit_event(
        db,
        company_id=company_id,
        action="purchase.order_created",
        entity_type="purchase_order",
        entity_id=created.id,
        entity_label_snapshot=created.name,
        changes=_purchase_order_audit_snapshot(created),
        **audit_request_context(request),
    )
    return created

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
    await require_procurement_capability(request, db, "procurement.orders_manage")
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    existing = await _verify_order(db, order_id, company["id"])
    before = _purchase_order_audit_snapshot(existing)
    updated = await service.update_order(db, order_id, order)
    if not updated:
        raise HTTPException(status_code=404, detail="Order not found")
    record_audit_event(
        db,
        company_id=company["id"],
        action="purchase.order_updated",
        entity_type="purchase_order",
        entity_id=updated.id,
        entity_label_snapshot=updated.name,
        changes={
            "before": before,
            "requested": order.model_dump(exclude_unset=True),
            "after": _purchase_order_audit_snapshot(updated),
        },
        **audit_request_context(request),
    )
    return updated

@router.delete("/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_order(request: Request, order_id: int, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.orders_manage")
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    order = await _verify_order(db, order_id, company["id"])
    order_snapshot = {
        "name": order.name,
        "status": order.status,
        "supplier": order.supplier,
        "container_type": order.container_type,
        "exchange_rate": order.exchange_rate,
    }
    record_audit_event(
        db,
        company_id=company["id"],
        action="purchase.order_deleted",
        entity_type="purchase_order",
        entity_id=order_id,
        entity_label_snapshot=order_snapshot["name"],
        changes=order_snapshot,
        **audit_request_context(request),
    )
    deleted = await service.delete_order(db, order_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Order not found")
    return None

@router.post("/orders/{order_id}/recalculate", response_model=PurchaseOrderResponse)
async def recalculate_order(request: Request, order_id: int, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.orders_manage")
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
    await require_procurement_capability(request, db, "procurement.orders_manage")
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    item.order_id = order_id # Force override
    new_item = await service.create_purchase_item(db, item, company["id"])
    
    from sqlalchemy import select
    from app.modules.purchase.models import PurchaseItem
    stmt = select(PurchaseItem).where(PurchaseItem.id == new_item.id).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    created = res.scalars().first()
    record_audit_event(
        db,
        company_id=company["id"],
        action="purchase.item_created",
        entity_type="purchase_item",
        entity_id=created.id,
        entity_label_snapshot=created.product_name,
        changes=_purchase_item_audit_snapshot(created),
        **audit_request_context(request),
    )
    return created

@router.patch("/orders/{order_id}/items/{item_id}", response_model=PurchaseItemResponse)
async def update_item(request: Request, order_id: int, item_id: int, item: PurchaseItemUpdate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.orders_manage")
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    from app.modules.purchase.models import PurchaseItem
    from sqlalchemy import select

    item_result = await db.execute(
        select(PurchaseItem).where(
            PurchaseItem.id == item_id,
            PurchaseItem.order_id == order_id,
            PurchaseItem.company_id == company["id"],
        )
    )
    existing = item_result.scalar_one_or_none()
    if not existing:
        raise HTTPException(status_code=404, detail="Item not found")
    before = _purchase_item_audit_snapshot(existing)
    updated = await service.update_purchase_item(db, item_id, item, order_id=order_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Item not found")
    record_audit_event(
        db,
        company_id=company["id"],
        action="purchase.item_updated",
        entity_type="purchase_item",
        entity_id=updated.id,
        entity_label_snapshot=updated.product_name,
        changes={
            "before": before,
            "requested": item.model_dump(exclude_unset=True, exclude={"variants"}),
            "after": _purchase_item_audit_snapshot(updated),
        },
        **audit_request_context(request),
    )
    return updated


@router.delete("/orders/{order_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(request: Request, order_id: int, item_id: int, keep_in_catalog: bool = False, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.orders_manage")
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    await _verify_order(db, order_id, company["id"])
    from app.modules.purchase.models import PurchaseItem
    from sqlalchemy import select

    item_result = await db.execute(
        select(PurchaseItem).where(
            PurchaseItem.id == item_id,
            PurchaseItem.order_id == order_id,
            PurchaseItem.company_id == company["id"],
        )
    )
    item = item_result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    item_snapshot = {
        "product_name": item.product_name,
        "product_code": item.product_code,
        "product_sku": item.product_sku,
        "quantity": item.quantity,
        "ncm_code": item.ncm_code,
    } if item else {}
    record_audit_event(
        db,
        company_id=company["id"],
        action=(
            "purchase.item_detached_from_order"
            if keep_in_catalog
            else "purchase.item_deleted"
        ),
        entity_type="purchase_item",
        entity_id=item_id,
        entity_label_snapshot=item_snapshot.get("product_name"),
        changes={**item_snapshot, "keep_in_catalog": keep_in_catalog},
        **audit_request_context(request),
    )
    deleted = await service.delete_purchase_item(
        db,
        item_id=item_id,
        order_id=order_id,
        keep_in_catalog=keep_in_catalog,
    )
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
    await require_procurement_capability(request, db, "procurement.catalog_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    item.order_id = None  # catalog item, not tied to any order
    new_item = await service.create_purchase_item(db, item, company["id"])
    
    from sqlalchemy import select
    from app.modules.purchase.models import PurchaseItem
    stmt = select(PurchaseItem).where(PurchaseItem.id == new_item.id).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    created = res.scalars().first()
    record_audit_event(
        db,
        company_id=company["id"],
        action="purchase.catalog_item_created",
        entity_type="purchase_item",
        entity_id=created.id,
        entity_label_snapshot=created.product_name,
        changes=_purchase_item_audit_snapshot(created),
        **audit_request_context(request),
    )
    return created

@router.put("/products/catalog/{item_id}", response_model=PurchaseItemResponse)
async def update_catalog_item(request: Request, item_id: int, item_data: PurchaseItemUpdate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.catalog_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    from app.modules.purchase.models import PurchaseItem
    from sqlalchemy import select

    item_result = await db.execute(
        select(PurchaseItem).where(
            PurchaseItem.id == item_id,
            PurchaseItem.company_id == company["id"],
        )
    )
    existing = item_result.scalar_one_or_none()
    if not existing:
        raise HTTPException(status_code=404, detail="Item do catálogo não encontrado")
    before = _purchase_item_audit_snapshot(existing)
    updated = await service.update_catalog_item(db, item_id, item_data, company["id"])
    if not updated:
        raise HTTPException(status_code=404, detail="Item do catálogo não encontrado")
    record_audit_event(
        db,
        company_id=company["id"],
        action="purchase.catalog_item_updated",
        entity_type="purchase_item",
        entity_id=updated.id,
        entity_label_snapshot=updated.product_name,
        changes={
            "before": before,
            "requested": item_data.model_dump(exclude_unset=True, exclude={"variants"}),
            "after": _purchase_item_audit_snapshot(updated),
        },
        **audit_request_context(request),
    )
    return updated

@router.delete("/products/catalog/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_catalog_item(request: Request, item_id: int, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.catalog_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    from app.modules.purchase.models import PurchaseItem
    from sqlalchemy import select

    item_result = await db.execute(
        select(PurchaseItem).where(
            PurchaseItem.id == item_id,
            PurchaseItem.company_id == company["id"],
        )
    )
    item = item_result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Item do catálogo não encontrado")
    item_snapshot = {
        "product_name": item.product_name,
        "product_code": item.product_code,
        "product_sku": item.product_sku,
        "quantity": item.quantity,
        "ncm_code": item.ncm_code,
    } if item else {}
    record_audit_event(
        db,
        company_id=company["id"],
        action="purchase.catalog_item_deleted",
        entity_type="purchase_item",
        entity_id=item_id,
        entity_label_snapshot=item_snapshot.get("product_name"),
        changes=item_snapshot,
        **audit_request_context(request),
    )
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
    await require_procurement_capability(request, db, "procurement.sync_sop")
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
async def extract_pdf(
    request: Request,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_async_session),
):
    await require_procurement_capability(request, db, "procurement.operations_manage")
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

@router.post("/upload-photo")
async def upload_product_photo(
    request: Request,
    file: UploadFile = File(...),
):
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")

    allowed_exts = {".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".avif"}
    filename = file.filename or "image.jpg"
    ext = os.path.splitext(filename)[1].lower()
    if ext not in allowed_exts:
        raise HTTPException(
            status_code=400,
            detail=f"Extensão de arquivo inválida ({ext}). Permitidas: {', '.join(sorted(allowed_exts))}"
        )

    upload_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "uploads", "products"))
    os.makedirs(upload_dir, exist_ok=True)
    
    unique_name = f"{uuid.uuid4().hex}{ext}"
    target_path = os.path.join(upload_dir, unique_name)

    contents = await file.read()
    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="O arquivo não pode exceder 10MB.")

    with open(target_path, "wb") as f:
        f.write(contents)

    relative_url = f"/uploads/products/{unique_name}"
    return {
        "status": "success",
        "url": relative_url,
        "filename": unique_name,
        "size": len(contents),
    }

