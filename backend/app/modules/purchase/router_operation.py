import asyncio
import json
import logging
from typing import List
from urllib.parse import urlparse

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy import select, text, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_tenant_db as get_async_session
from app.core.config import settings
from app.core.database import async_session_factory
from app.core.realtime import (
    REALTIME_TICKET_TTL_SECONDS,
    create_realtime_ticket,
    decode_realtime_ticket,
)
from app.modules.purchase.access import require_procurement_capability
from app.core.time import utcnow
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.notifications.models import Notification
from app.modules.purchase.models import (
    ImportOperation,
    OperationDefinitiveCost,
    OperationDocument,
    OperationNote,
    PurchaseOrder,
    PurchaseItem,
)
from app.modules.purchase.schemas import (
    ImportOperationBase,
    ImportOperationResponse,
    ImportOperationUpdate,
    OperationSubmitReviewRequest,
    OperationReviewDecisionRequest,
    OperationNoteCreate,
    OperationNoteResponse,
    OperationChatRealtimeSession,
    PurchaseItemCreate,
    PurchaseItemResponse,
    PurchaseItemUpdate,
)
from app.modules.purchase.service import recalculate_order
from app.modules.purchase import service
from app.modules.purchase.chat_realtime import (
    OPERATION_CHAT_CHANNEL,
    operation_chat_hub,
    operation_chat_key,
)

# Prefix handled in main.py
router = APIRouter(tags=["Purchase Operations"])
logger = logging.getLogger(__name__)


_LEGACY_NOTE_PREFIXES = {
    "[LOGÍSTICA]": "logistica",
    "[FINANCEIRO]": "financeiro",
    "[DOCUMENTOS]": "documentos",
    "[URGENTE]": "urgente",
}


def _operation_note_response(note: OperationNote) -> OperationNoteResponse:
    """Expose legacy prefixed notes through the new structured contract."""

    content = note.content
    category = getattr(note, "category", "geral") or "geral"
    if category == "geral":
        for prefix, legacy_category in _LEGACY_NOTE_PREFIXES.items():
            if content.startswith(prefix):
                category = legacy_category
                content = content[len(prefix) :].strip()
                break

    return OperationNoteResponse(
        id=note.id,
        operation_id=note.operation_id,
        author_id=note.author_id,
        author_name=note.author_name,
        content=content,
        category=category,
        mentions=note.mentions,
        created_at=note.created_at,
        edited_at=getattr(note, "edited_at", None),
    )


def _note_event(event_type: str, note: OperationNote) -> dict:
    return {
        "type": event_type,
        "operation_id": note.operation_id,
        "message": _operation_note_response(note).model_dump(mode="json"),
    }


def _websocket_origin_allowed(websocket: WebSocket) -> bool:
    origin = websocket.headers.get("origin")
    if not origin:
        return settings.ENV == "development"

    normalized = origin.rstrip("/")
    allowed = {str(item).rstrip("/") for item in settings.BACKEND_CORS_ORIGINS}
    if normalized in allowed:
        return True

    parsed = urlparse(origin)
    return settings.ENV == "development" and parsed.hostname in {
        "localhost",
        "127.0.0.1",
    }


def _operation_audit_snapshot(operation) -> dict:
    return {
        "name": operation.name,
        "status": operation.status,
        "container_type": operation.container_type,
        "calculation_mode": operation.calculation_mode,
        "invoice_number": operation.invoice_number,
        "exchange_rate": operation.exchange_rate,
    }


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


async def _require_company_operation(
    db: AsyncSession,
    operation_id: int,
    company_id: int,
) -> ImportOperation:
    result = await db.execute(
        select(ImportOperation).where(
            ImportOperation.id == operation_id,
            ImportOperation.company_id == company_id,
        )
    )
    operation = result.scalars().first()
    if not operation:
        raise HTTPException(status_code=404, detail="Operation not found")
    return operation

def _sanitize_datetimes(model_obj):
    """Recursively strip timezones from datetime fields of a SQLModel/SQLAlchemy object without triggering lazy loads."""
    from datetime import datetime
    # Use __dict__ to iterate only over loaded columns and avoid triggering relationship loads
    for attr, val in model_obj.__dict__.items():
        if isinstance(val, datetime) and val.tzinfo is not None:
            try:
                setattr(model_obj, attr, val.replace(tzinfo=None))
            except:
                continue

@router.get("", response_model=List[ImportOperationResponse])
async def list_operations(request: Request, db: AsyncSession = Depends(get_async_session)):
    company_id = request.state.company["id"]
    stmt = select(ImportOperation).where(ImportOperation.company_id == company_id).options(
        selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants),
        selectinload(ImportOperation.items).selectinload(PurchaseItem.variants)
    ).order_by(ImportOperation.created_at.desc())
    result = await db.execute(stmt)
    ops = result.scalars().all()
    
    # Sanitize datetimes for all operations
    for op in ops:
        _sanitize_datetimes(op)
        for container in op.containers:
            _sanitize_datetimes(container)
    
    return ops

@router.post("/{operation_id}/items", response_model=PurchaseItemResponse)
async def add_operation_item(request: Request, operation_id: int, item: PurchaseItemCreate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    
    # Verify operation
    op_res = await db.execute(select(ImportOperation).where(ImportOperation.id == operation_id, ImportOperation.company_id == company["id"]))
    if not op_res.scalars().first(): raise HTTPException(status_code=404, detail="Operation not found")
    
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
async def update_operation_item(request: Request, operation_id: int, item_id: int, item_update: PurchaseItemUpdate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    
    op_res = await db.execute(select(ImportOperation).where(ImportOperation.id == operation_id, ImportOperation.company_id == company["id"]))
    if not op_res.scalars().first(): raise HTTPException(status_code=404, detail="Operation not found")
    item_res = await db.execute(
        select(PurchaseItem).where(
            PurchaseItem.id == item_id,
            PurchaseItem.operation_id == operation_id,
            PurchaseItem.company_id == company["id"],
        )
    )
    existing = item_res.scalars().first()
    if not existing: raise HTTPException(status_code=404, detail="Item not found")
    before = _operation_item_audit_snapshot(existing)
    updated = await service.update_purchase_item(db, item_id, item_update, operation_id=operation_id)
    if not updated: raise HTTPException(status_code=404, detail="Item not found")
    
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
            "requested": item_update.model_dump(exclude_unset=True, exclude={"variants"}),
            "after": _operation_item_audit_snapshot(updated_item),
        },
        **audit_request_context(request),
    )
    return updated_item

@router.delete("/{operation_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_operation_item(request: Request, operation_id: int, item_id: int, keep_in_catalog: bool = False, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    
    op_res = await db.execute(select(ImportOperation).where(ImportOperation.id == operation_id, ImportOperation.company_id == company["id"]))
    if not op_res.scalars().first(): raise HTTPException(status_code=404, detail="Operation not found")
    item_res = await db.execute(
        select(PurchaseItem).where(
            PurchaseItem.id == item_id,
            PurchaseItem.operation_id == operation_id,
            PurchaseItem.company_id == company["id"],
        )
    )
    item = item_res.scalars().first()
    if not item: raise HTTPException(status_code=404, detail="Item not found")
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
    deleted = await service.delete_purchase_item(db, item_id, operation_id=operation_id, keep_in_catalog=keep_in_catalog)
    if not deleted: raise HTTPException(status_code=404, detail="Item not found")
    return None

@router.post("", response_model=ImportOperationResponse)
async def create_operation(request: Request, operation: ImportOperationBase, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company_id = request.state.company["id"]
    op_dict = operation.dict()
    op_dict["company_id"] = company_id
    db_operation = ImportOperation(**op_dict)
    db.add(db_operation)
    await db.flush()
    record_audit_event(
        db,
        company_id=company_id,
        action="purchase.operation_created",
        entity_type="import_operation",
        entity_id=db_operation.id,
        entity_label_snapshot=db_operation.name,
        changes=_operation_audit_snapshot(db_operation),
        **audit_request_context(request),
    )
    await db.commit()
    await db.refresh(db_operation)
    
    # Fix MissingGreenlet: Reload with relationships
    stmt = select(ImportOperation).where(
        ImportOperation.id == db_operation.id,
        ImportOperation.company_id == company_id,
    ).options(
        selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants),
        selectinload(ImportOperation.items).selectinload(PurchaseItem.variants)
    )
    result = await db.execute(stmt)
    db_operation = result.scalars().first()
    return db_operation

@router.get("/{operation_id}", response_model=ImportOperationResponse)
async def get_operation(request: Request, operation_id: int, db: AsyncSession = Depends(get_async_session)):
    try:
        company_id = request.state.company["id"]
        stmt = select(ImportOperation).where(
            ImportOperation.id == operation_id, 
            ImportOperation.company_id == company_id
        ).options(
            selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants),
            selectinload(ImportOperation.items).selectinload(PurchaseItem.variants)
        )
        result = await db.execute(stmt)
        operation = result.scalars().first()
        if not operation:
            raise HTTPException(status_code=404, detail="Operation not found")
        
        # Sanitize datetimes
        _sanitize_datetimes(operation)
        for container in operation.containers:
            _sanitize_datetimes(container)
            for item in container.items:
                _sanitize_datetimes(item)
                for variant in item.variants:
                    _sanitize_datetimes(variant)
        for item in operation.items:
            _sanitize_datetimes(item)
            for variant in item.variants:
                _sanitize_datetimes(variant)
            
        return operation
    except Exception as e:
        logger.exception("Failed to load purchase operation %s", operation_id)
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail="Unable to load operation")

@router.patch("/{operation_id}", response_model=ImportOperationResponse)
async def update_operation(request: Request, operation_id: int, operation_update: ImportOperationUpdate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada. Verifique o cabeçalho x-company-slug.")
    company_id = company["id"]

    stmt = select(ImportOperation).where(
        ImportOperation.id == operation_id, 
        ImportOperation.company_id == company_id
    )
    result = await db.execute(stmt)
    db_operation = result.scalars().first()
    
    if not db_operation:
        raise HTTPException(status_code=404, detail="Operação não encontrada")
    before = _operation_audit_snapshot(db_operation)
    operation_data = operation_update.dict(exclude_unset=True)

    timeline_keys = [
        "date_entregue", "date_aduana", "date_transporte",
        "date_embarcado", "date_estufagem", "date_fabricacao"
    ]
    old_timeline_dates = {k: getattr(db_operation, k) for k in timeline_keys}
    
    from datetime import datetime
    for key, value in operation_data.items():
        # Convert offset-aware datetimes to naive to avoid asyncpg crash
        if isinstance(value, datetime) and value.tzinfo is not None:
            value = value.replace(tzinfo=None)
        
        if hasattr(db_operation, key):
            setattr(db_operation, key, value)
        else:
            pass
        
    # Synchronization: If operation status changes, update all its containers
    if "status" in operation_data:
        from sqlalchemy import update
        await db.execute(
            update(PurchaseOrder)
            .where(PurchaseOrder.operation_id == operation_id)
            .values(status=operation_data["status"])
        )
        
    db.add(db_operation)

    # Recalculate operation (both operation items and containers) before the
    # single commit so the mode change and derived totals are atomic. The
    # recalculation query also eagerly loads the graph needed by the response.
    try:
        db_operation = await service.recalculate_operation(db, operation_id, commit=False)
        if not db_operation:
            raise HTTPException(status_code=404, detail="Operação não encontrada")

        # Emit persistent outbox event if timeline dates changed
        timeline_changed = any(
            getattr(db_operation, k) != old_timeline_dates.get(k)
            for k in timeline_keys
            if k in operation_data
        )
        if timeline_changed:
            from app.modules.workflow.service import WorkflowService
            old_eta = old_timeline_dates.get("date_entregue")
            new_eta = db_operation.date_entregue

            delay_days = 0
            if new_eta and old_eta:
                try:
                    delay_days = (new_eta.date() - old_eta.date()).days
                except Exception:
                    pass

            impacted_items = []
            if hasattr(db_operation, "items") and db_operation.items:
                for it in db_operation.items:
                    impacted_items.append({
                        "sku": getattr(it, "product_sku", None) or getattr(it, "product_code", None),
                        "name": getattr(it, "product_name", None),
                        "quantity": float(getattr(it, "quantity", 0) or 0),
                        "item_id": getattr(it, "id", None),
                    })

            agg_version = int(db_operation.updated_at.timestamp()) if db_operation.updated_at else int(datetime.utcnow().timestamp())
            idempotency_key = f"op_timeline_{operation_id}_{agg_version}_{new_eta}"

            await WorkflowService.emit_event_in_tx(
                db=db,
                company_id=company_id,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id=str(operation_id),
                aggregate_version=agg_version,
                payload={
                    "operation_name": db_operation.name,
                    "old_eta": old_eta.isoformat() if old_eta else None,
                    "new_eta": new_eta.isoformat() if new_eta else None,
                    "delay_days": delay_days,
                    "items": impacted_items,
                    "timeline_changes": {
                        k: {
                            "old": old_timeline_dates[k].isoformat() if old_timeline_dates[k] else None,
                            "new": getattr(db_operation, k).isoformat() if getattr(db_operation, k) else None,
                        }
                        for k in timeline_keys
                        if getattr(db_operation, k) != old_timeline_dates.get(k)
                    },
                },
                idempotency_key=idempotency_key,
            )

        record_audit_event(
            db,
            company_id=company_id,
            action="purchase.operation_updated",
            entity_type="import_operation",
            entity_id=operation_id,
            entity_label_snapshot=db_operation.name,
            changes={
                "before": before,
                "requested": operation_data,
                "after": _operation_audit_snapshot(db_operation),
            },
            **audit_request_context(request),
        )
        await db.commit()
    except Exception as e:
        await db.rollback()
        if isinstance(e, HTTPException):
            raise
        logger.exception("Failed to update purchase operation %s", operation_id)
        raise HTTPException(status_code=500, detail="Unable to update operation") from e

    return db_operation

@router.post("/{operation_id}/submit-review", response_model=ImportOperationResponse)
async def submit_operation_for_review(
    request: Request,
    operation_id: int,
    payload: OperationSubmitReviewRequest = None,
    db: AsyncSession = Depends(get_async_session),
):
    """Submit an import operation / purchase order for supervisory review."""
    actor = await require_procurement_capability(request, db, "procurement.operations_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada.")
    company_id = company["id"]

    try:
        operation = await service.submit_operation_for_review(
            db,
            operation_id=operation_id,
            company_id=company_id,
            actor_id=actor.get("id", "anonymous"),
            notes=payload.notes if payload else None,
        )
        if not operation:
            raise HTTPException(status_code=404, detail="Operação não encontrada")
        record_audit_event(
            db,
            company_id=company_id,
            action="purchase.operation_submitted_for_review",
            entity_type="import_operation",
            entity_id=operation_id,
            entity_label_snapshot=operation.name,
            changes={
                "approval_status": operation.approval_status,
                "submitted_by": operation.submitted_by,
                "notes": payload.notes if payload else None,
            },
            **audit_request_context(request),
        )
        await db.commit()
        return operation
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except Exception as exc:
        await db.rollback()
        if isinstance(exc, HTTPException):
            raise
        logger.exception("Failed to submit purchase operation %s for review", operation_id)
        raise HTTPException(status_code=500, detail="Erro ao enviar operação para revisão.") from exc


@router.post("/{operation_id}/decide", response_model=ImportOperationResponse)
async def decide_operation_review(
    request: Request,
    operation_id: int,
    payload: OperationReviewDecisionRequest,
    db: AsyncSession = Depends(get_async_session),
):
    """Approve, request changes or reopen an import operation review."""
    actor = await require_procurement_capability(request, db, "procurement.operations_manage")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada.")
    company_id = company["id"]

    try:
        operation = await service.decide_operation_review(
            db,
            operation_id=operation_id,
            company_id=company_id,
            decision=payload.decision,
            actor_id=actor.get("id", "anonymous"),
            actor_role=actor.get("role"),
            notes=payload.notes,
            is_superuser=actor.get("is_superuser", False),
        )
        if not operation:
            raise HTTPException(status_code=404, detail="Operação não encontrada")
        record_audit_event(
            db,
            company_id=company_id,
            action="purchase.operation_review_decided",
            entity_type="import_operation",
            entity_id=operation_id,
            entity_label_snapshot=operation.name,
            changes={
                "decision": payload.decision,
                "approval_status": operation.approval_status,
                "reviewed_by": operation.reviewed_by,
                "notes": payload.notes,
                "snapshot": {
                    "total_fob": operation.approved_total_fob,
                    "total_cif": operation.approved_total_cif,
                    "total_landed_cost": operation.approved_total_landed_cost,
                    "exchange_rate": operation.approved_exchange_rate,
                } if payload.decision == "approve" else None,
            },
            **audit_request_context(request),
        )
        await db.commit()
        return operation
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except Exception as exc:
        await db.rollback()
        if isinstance(exc, HTTPException):
            raise
        logger.exception("Failed to decide review for purchase operation %s", operation_id)
        raise HTTPException(status_code=500, detail="Erro ao decidir revisão da operação.") from exc


@router.delete("/{operation_id}")
async def delete_operation(request: Request, operation_id: int, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company_id = request.state.company["id"]
    stmt = select(ImportOperation).where(
        ImportOperation.id == operation_id,
        ImportOperation.company_id == company_id
    )
    result = await db.execute(stmt)
    db_operation = result.scalars().first()
    if not db_operation:
        raise HTTPException(status_code=404, detail="Operation not found")
    snapshot = _operation_audit_snapshot(db_operation)
    record_audit_event(
        db,
        company_id=company_id,
        action="purchase.operation_deleted",
        entity_type="import_operation",
        entity_id=operation_id,
        entity_label_snapshot=db_operation.name,
        changes=snapshot,
        **audit_request_context(request),
    )
    # Cascade manual deletion to avoid IntegrityErrors
    # 1. Notes
    await db.execute(delete(OperationNote).where(OperationNote.operation_id == operation_id))
    
    # 2. Definitive Costs
    await db.execute(delete(OperationDefinitiveCost).where(OperationDefinitiveCost.operation_id == operation_id))
    
    # 3. Documents (and files)
    doc_stmt = select(OperationDocument).where(OperationDocument.operation_id == operation_id)
    doc_result = await db.execute(doc_stmt)
    documents = doc_result.scalars().all()
    for doc in documents:
        try:
            fname = doc.file_url.split('/')[-1]
            fpath_file = PURCHASE_UPLOAD_DIR / fname
            if fpath_file.exists():
                fpath_file.unlink()
        except: pass
        await db.delete(doc)
    
    # 4. Containers and Items
    ord_stmt = select(PurchaseOrder).where(PurchaseOrder.operation_id == operation_id)
    ord_result = await db.execute(ord_stmt)
    orders = ord_result.scalars().all()
    for order in orders:
        # Get items for order to delete variants
        item_stmt = select(PurchaseItem.id).where(PurchaseItem.order_id == order.id)
        item_ids_result = await db.execute(item_stmt)
        item_ids = item_ids_result.scalars().all()
        if item_ids:
            from app.modules.purchase.models import PurchaseItemVariant
            await db.execute(delete(PurchaseItemVariant).where(PurchaseItemVariant.item_id.in_(item_ids)))

        # Delete items of each order
        await db.execute(delete(PurchaseItem).where(PurchaseItem.order_id == order.id))
        await db.delete(order)

    # 5. Finally, the Operation
    await db.delete(db_operation)
    await db.commit()
    return {"ok": True}

# Endpoint to Link Container to Operation
@router.post("/{operation_id}/containers/{container_id}")
async def link_container(request: Request, operation_id: int, container_id: int, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.operations_manage")
    company_id = request.state.company["id"]
    stmt = select(ImportOperation).where(
        ImportOperation.id == operation_id,
        ImportOperation.company_id == company_id
    )
    result = await db.execute(stmt)
    operation = result.scalars().first()
    if not operation:
        raise HTTPException(status_code=404, detail="Operation not found")
    
    container_result = await db.execute(select(PurchaseOrder).where(
        PurchaseOrder.id == container_id,
        PurchaseOrder.company_id == company_id,
    ))
    container = container_result.scalars().first()
    if not container:
        raise HTTPException(status_code=404, detail="Container not found")
    
    container.operation_id = operation_id
    db.add(container)
    await db.flush()
    
    # Recalculate container costs now that it is linked to an operation
    await recalculate_order(db, container_id, commit=False)

    record_audit_event(
        db,
        company_id=company_id,
        action="purchase.container_linked",
        entity_type="purchase_order",
        entity_id=container_id,
        entity_label_snapshot=container.name,
        changes={"operation_id": operation_id},
        **audit_request_context(request),
    )
    await db.commit()

    return {"ok": True}


import shutil
from datetime import datetime
from pathlib import Path

from fastapi import File as FastAPIFile
from fastapi import UploadFile
from fastapi.responses import FileResponse

from app.core.config import settings

PURCHASE_UPLOAD_DIR = Path('uploads/purchase')
PURCHASE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# --- Definitive Costs ---

@router.get('/{operation_id}/definitive-costs')
async def get_definitive_costs(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    await _require_company_operation(db, operation_id, request.state.company["id"])
    stmt = select(OperationDefinitiveCost).where(OperationDefinitiveCost.operation_id == operation_id)
    result = await db.execute(stmt)
    costs = result.scalars().first()
    if not costs:
        return OperationDefinitiveCost(operation_id=operation_id).model_dump()
    return costs

@router.put('/{operation_id}/definitive-costs')
async def upsert_definitive_costs(
    operation_id: int,
    body: dict,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    await require_procurement_capability(request, db, "procurement.taxes_manage")
    await _require_company_operation(db, operation_id, request.state.company["id"])
    stmt = select(OperationDefinitiveCost).where(OperationDefinitiveCost.operation_id == operation_id)
    result = await db.execute(stmt)
    costs = result.scalars().first()
    before_fields = sorted(body.keys())
    
    if costs:
        for key, value in body.items():
            if hasattr(costs, key) and key not in ('id', 'operation_id'):
                setattr(costs, key, value)
    else:
        costs = OperationDefinitiveCost(operation_id=operation_id, **{k: v for k, v in body.items() if k not in ('id', 'operation_id')})
        db.add(costs)
    
    await db.flush()

    container_result = await db.execute(
        select(PurchaseOrder.id).where(PurchaseOrder.operation_id == operation_id)
    )
    container_ids = container_result.scalars().all()
    for container_id in container_ids:
        await recalculate_order(db, container_id, commit=False)

    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.definitive_costs_updated",
        entity_type="operation_definitive_cost",
        entity_id=costs.id,
        entity_label_snapshot=str(operation_id),
        changes={
            "fields": before_fields,
            "operation_id": operation_id,
            "recalculated_containers": len(container_ids),
        },
        **audit_request_context(request),
    )

    await db.commit()
    await db.refresh(costs)
    return costs


# --- Document Uploads ---

@router.get('/{operation_id}/documents')
async def list_documents(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    await _require_company_operation(db, operation_id, request.state.company["id"])
    stmt = select(OperationDocument).where(OperationDocument.operation_id == operation_id).order_by(OperationDocument.uploaded_at.desc())
    result = await db.execute(stmt)
    return result.scalars().all()

@router.post('/{operation_id}/documents/upload')
async def upload_document(
    operation_id: int,
    doc_type: str,
    request: Request,
    file: UploadFile = FastAPIFile(...),
    db: AsyncSession = Depends(get_async_session)
):
    await require_procurement_capability(request, db, "procurement.documents_manage")
    await _require_company_operation(db, operation_id, request.state.company["id"])
    timestamp = int(utcnow().timestamp())
    safe_name = f'{timestamp}_{file.filename}'
    file_path = PURCHASE_UPLOAD_DIR / safe_name
    
    with open(file_path, 'wb') as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    doc = OperationDocument(
        operation_id=operation_id,
        doc_type=doc_type,
        file_name=file.filename,
        file_url=f'{settings.API_V1_STR}/purchase/operations/documents/file/{safe_name}'
    )
    db.add(doc)
    await db.flush()
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.operation_document_uploaded",
        entity_type="operation_document",
        entity_id=doc.id,
        entity_label_snapshot=doc.file_name,
        changes={
            "operation_id": operation_id,
            "doc_type": doc_type,
            "file_name": doc.file_name,
        },
        **audit_request_context(request),
    )
    await db.commit()
    await db.refresh(doc)
    return doc

@router.get('/documents/file/{filename}')
async def serve_document(
    filename: str,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    result = await db.execute(
        select(OperationDocument)
        .join(ImportOperation, OperationDocument.operation_id == ImportOperation.id)
        .where(
            OperationDocument.file_url.like(f"%/{filename}"),
            ImportOperation.company_id == request.state.company["id"],
        )
    )
    if not result.scalars().first():
        raise HTTPException(status_code=404, detail="File not found")
    file_path = PURCHASE_UPLOAD_DIR / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail='File not found')
    return FileResponse(file_path)

@router.delete('/documents/{document_id}')
async def delete_document(
    document_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    await require_procurement_capability(request, db, "procurement.documents_manage")
    result = await db.execute(
        select(OperationDocument)
        .join(ImportOperation, OperationDocument.operation_id == ImportOperation.id)
        .where(
            OperationDocument.id == document_id,
            ImportOperation.company_id == request.state.company["id"],
        )
    )
    doc = result.scalars().first()
    if not doc:
        raise HTTPException(status_code=404, detail='Document not found')
    
    # Try to delete from disk
    try:
        fname = doc.file_url.split('/')[-1]
        fpath = PURCHASE_UPLOAD_DIR / fname
        if fpath.exists():
            fpath.unlink()
    except Exception:
        pass
    
    await db.delete(doc)
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.operation_document_deleted",
        entity_type="operation_document",
        entity_id=document_id,
        entity_label_snapshot=doc.file_name,
        changes={
            "operation_id": doc.operation_id,
            "file_name": doc.file_name,
            "doc_type": doc.doc_type,
        },
        **audit_request_context(request),
    )
    await db.commit()
    return {'ok': True}

# --- Users (For Mentions) ---

@router.get('/users/mentionable')
async def list_mentionable_users(db: AsyncSession = Depends(get_async_session)):
    query = text("SELECT id, name, email FROM \"user\"")
    result = await db.execute(query)
    users = [dict(row._mapping) for row in result.fetchall()]
    return users

# --- Notes ---

@router.post(
    '/{operation_id}/notes/realtime-session',
    response_model=OperationChatRealtimeSession,
)
async def create_notes_realtime_session(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    company_id = request.state.company["id"]
    await _require_company_operation(db, operation_id, company_id)
    user_data = request.state.user
    ticket = create_realtime_ticket(
        channel=OPERATION_CHAT_CHANNEL,
        company_id=company_id,
        resource_id=operation_id,
        user_id=str(user_data["id"]),
    )
    return OperationChatRealtimeSession(
        ticket=ticket,
        expires_in=REALTIME_TICKET_TTL_SECONDS,
    )


@router.websocket('/{operation_id}/notes/ws')
async def operation_notes_websocket(websocket: WebSocket, operation_id: int):
    """Subscribe an authorized browser to events from one operation chat."""

    await websocket.accept()
    channel_key: str | None = None
    if not _websocket_origin_allowed(websocket):
        await websocket.send_json(
            {"type": "connection.error", "message": "Origem não autorizada."}
        )
        await websocket.close(code=4403)
        return

    try:
        auth_message = await asyncio.wait_for(websocket.receive_json(), timeout=10)
        if not isinstance(auth_message, dict) or auth_message.get("type") != "authenticate":
            raise ValueError("Missing websocket authentication")

        claims = decode_realtime_ticket(str(auth_message.get("ticket", "")))
        if (
            claims.get("channel") != OPERATION_CHAT_CHANNEL
            or int(claims.get("resource_id", 0)) != operation_id
            or not claims.get("sub")
        ):
            raise ValueError("Realtime ticket does not match this conversation")

        company_id = int(claims["company_id"])
        async with async_session_factory() as db:
            operation = await _require_company_operation(db, operation_id, company_id)
            if operation is None:  # pragma: no cover - helper raises on missing operation
                raise ValueError("Operation not found")

        channel_key = operation_chat_key(company_id, operation_id)
        online_count = await operation_chat_hub.subscribe(channel_key, websocket)
        await websocket.send_json(
            {
                "type": "connection.ready",
                "operation_id": operation_id,
                "online_count": online_count,
            }
        )
        await operation_chat_hub.broadcast(
            channel_key,
            {
                "type": "presence.updated",
                "operation_id": operation_id,
                "online_count": online_count,
            },
        )

        while True:
            message = await websocket.receive_json()
            if not isinstance(message, dict):
                continue
            if message.get("type") == "ping":
                await websocket.send_json(
                    {
                        "type": "pong",
                        "server_time": utcnow().isoformat(),
                    }
                )
    except asyncio.TimeoutError:
        await websocket.send_json(
            {"type": "connection.error", "message": "Autenticação expirada."}
        )
        await websocket.close(code=4401)
    except (HTTPException, KeyError, TypeError, ValueError):
        await websocket.send_json(
            {"type": "connection.error", "message": "Conexão não autorizada."}
        )
        await websocket.close(code=4401)
    except WebSocketDisconnect:
        pass
    finally:
        if channel_key is not None:
            online_count = await operation_chat_hub.unsubscribe(channel_key, websocket)
            await operation_chat_hub.broadcast(
                channel_key,
                {
                    "type": "presence.updated",
                    "operation_id": operation_id,
                    "online_count": online_count,
                },
            )


@router.get('/{operation_id}/notes', response_model=List[OperationNoteResponse])
async def list_notes(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    stmt = (
        select(OperationNote)
        .join(ImportOperation, OperationNote.operation_id == ImportOperation.id)
        .where(
            OperationNote.operation_id == operation_id,
            ImportOperation.company_id == request.state.company["id"],
        )
        .order_by(OperationNote.created_at.asc())
    )
    result = await db.execute(stmt)
    return [_operation_note_response(note) for note in result.scalars().all()]

@router.post('/{operation_id}/notes', response_model=OperationNoteResponse)
async def create_note(
    operation_id: int, 
    note: OperationNoteCreate, 
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    await require_procurement_capability(request, db, "procurement.notes_manage")
    op_stmt = select(ImportOperation).where(
        ImportOperation.id == operation_id,
        ImportOperation.company_id == request.state.company["id"],
    )
    op = (await db.execute(op_stmt)).scalars().first()
    if not op:
        raise HTTPException(status_code=404, detail="Operation not found")

    user_data = request.state.user if hasattr(request.state, "user") else None
    if not user_data:
        raise HTTPException(status_code=401, detail="Unauthorized")

    new_note = OperationNote(
        operation_id=operation_id,
        author_id=user_data.get("id"),
        author_name=user_data.get("name"),
        content=note.content.strip(),
        category=note.category,
        mentions=note.mentions
    )
    db.add(new_note)
    await db.flush()

    # Handle notifications for mentions
    try:
        mentioned_users = json.loads(note.mentions)
        for u_id in mentioned_users:
            if str(u_id) != str(user_data.get("id")):  # Don't notify the author
                notif = Notification(
                    company_id=request.state.company["id"],
                    title="Nova menção em Operação",
                    message=f"{user_data.get('name')} mencionou você na operação {op.name}",
                    type="info",
                    entity_type="operation",
                    entity_id=operation_id,
                    url=f"/purchases/{operation_id}?tab=notas"
                )
                db.add(notif)
    except Exception as e:
        print(f"Error parsing mentions: {e}")

    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.operation_note_created",
        entity_type="operation_note",
        entity_id=new_note.id,
        entity_label_snapshot=op.name,
        changes={
            "operation_id": operation_id,
            "content_length": len(note.content or ""),
            "mentions_length": len(note.mentions or ""),
        },
        **audit_request_context(request),
    )
    await db.commit()
    await db.refresh(new_note)
    await operation_chat_hub.broadcast(
        operation_chat_key(request.state.company["id"], operation_id),
        _note_event("message.created", new_note),
    )
    return _operation_note_response(new_note)

@router.delete('/{operation_id}/notes/{note_id}')
async def delete_note(
    operation_id: int, 
    note_id: int, 
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    await require_procurement_capability(request, db, "procurement.notes_manage")
    stmt = (
        select(OperationNote)
        .join(ImportOperation, OperationNote.operation_id == ImportOperation.id)
        .where(
            OperationNote.id == note_id,
            OperationNote.operation_id == operation_id,
            ImportOperation.company_id == request.state.company["id"],
        )
    )
    result = await db.execute(stmt)
    note = result.scalars().first()
    
    if not note:
        raise HTTPException(status_code=404, detail="Mensagem não encontrada")

    user_data = request.state.user if hasattr(request.state, "user") else None
    if not user_data:
        raise HTTPException(status_code=401, detail="Não autorizado")

    if str(note.author_id) != str(user_data.get("id")):
        raise HTTPException(status_code=403, detail="Apenas o autor pode excluir esta mensagem")

    await db.delete(note)
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.operation_note_deleted",
        entity_type="operation_note",
        entity_id=note_id,
        entity_label_snapshot=str(operation_id),
        changes={"operation_id": operation_id},
        **audit_request_context(request),
    )
    await db.commit()
    await operation_chat_hub.broadcast(
        operation_chat_key(request.state.company["id"], operation_id),
        {
            "type": "message.deleted",
            "operation_id": operation_id,
            "message_id": note_id,
        },
    )
    return {"ok": True}

@router.put('/{operation_id}/notes/{note_id}', response_model=OperationNoteResponse)
async def update_note(
    operation_id: int,
    note_id: int,
    note_data: OperationNoteCreate,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    await require_procurement_capability(request, db, "procurement.notes_manage")
    stmt = (
        select(OperationNote)
        .join(ImportOperation, OperationNote.operation_id == ImportOperation.id)
        .where(
            OperationNote.id == note_id,
            OperationNote.operation_id == operation_id,
            ImportOperation.company_id == request.state.company["id"],
        )
    )
    result = await db.execute(stmt)
    note = result.scalars().first()

    if not note:
        raise HTTPException(status_code=404, detail="Mensagem não encontrada")

    user_data = request.state.user if hasattr(request.state, "user") else None
    if not user_data:
        raise HTTPException(status_code=401, detail="Não autorizado")

    # Author verification
    if str(note.author_id) != str(user_data.get("id")):
        raise HTTPException(status_code=403, detail="Apenas o autor pode editar esta mensagem")

    # 2 minutes limit verification (120s + 15s grace for latency)
    now = utcnow()
    created = note.created_at
    if created.tzinfo is not None:
        created = created.replace(tzinfo=None)
    if now.tzinfo is not None:
        now = now.replace(tzinfo=None)

    elapsed_seconds = (now - created).total_seconds()
    if elapsed_seconds > 135:
        raise HTTPException(
            status_code=400, 
            detail="O tempo limite de 2 minutos para edição desta mensagem expirou."
        )

    previous_content_length = len(note.content or "")
    previous_mentions_length = len(note.mentions or "")
    previous_category = note.category
    note.content = note_data.content.strip()
    note.category = note_data.category
    note.mentions = note_data.mentions
    note.edited_at = utcnow()
    db.add(note)
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.operation_note_updated",
        entity_type="operation_note",
        entity_id=note_id,
        entity_label_snapshot=str(operation_id),
        changes={
            "operation_id": operation_id,
            "fields": ["content", "mentions"],
            "content_length": {
                "before": previous_content_length,
                "after": len(note_data.content or ""),
            },
            "mentions_length": {
                "before": previous_mentions_length,
                "after": len(note_data.mentions or ""),
            },
            "category": {
                "before": previous_category,
                "after": note_data.category,
            },
        },
        **audit_request_context(request),
    )
    await db.commit()
    await db.refresh(note)
    await operation_chat_hub.broadcast(
        operation_chat_key(request.state.company["id"], operation_id),
        _note_event("message.updated", note),
    )
    return _operation_note_response(note)

@router.get("/forecast/payments")
async def get_forecast_payments(
    year: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """
    Returns an array of 12 elements with the total payments (in BRL) scheduled for each month of the given year.
    Also returns weekly_payments as a 12x4 matrix.
    Calculates P1, P2 and Nacionalização based on the operations data.
    Also returns a detailed breakdown per operation with monthly and weekly payments.
    """
    company_id = request.state.company["id"]
    stmt = select(ImportOperation).where(ImportOperation.company_id == company_id).options(
        selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items)
    )
    result = await db.execute(stmt)
    ops = result.scalars().all()
    
    def get_week_idx(day: int) -> int:
        if day <= 7: return 0
        if day <= 14: return 1
        if day <= 21: return 2
        return 3
    
    monthly_payments = [0.0] * 12
    weekly_payments = [[0.0] * 4 for _ in range(12)]
    operations_breakdown = []
    
    for op in ops:
        dolar = op.exchange_rate or 1.0
        pct_p1 = op.financeiro_pct_primeiro if op.financeiro_pct_primeiro is not None else 100.0
        pct_p2 = op.financeiro_pct_segundo if op.financeiro_pct_segundo is not None else 0.0
        
        pi = 0.0
        mold = 0.0
        real_total = 0.0
        
        for container in op.containers:
            for item in container.items:
                pi += (item.fob_30_percent or 0.0)
                mold += (item.fob_70_percent or 0.0)
                real_total += (item.real_total_import_cost or 0.0)
                
        p1_usd = pi * (pct_p1 / 100.0)
        p2_usd = pi * (pct_p2 / 100.0) + mold
        
        p1_brl = p1_usd * dolar
        p2_brl = p2_usd * dolar
        
        total_pagos_brl = (pi + mold) * dolar
        nac_brl = real_total - total_pagos_brl
        
        op_monthly_payments = [0.0] * 12
        op_weekly_payments = [[0.0] * 4 for _ in range(12)]
        
        if op.date_primeiro_pagamento and op.date_primeiro_pagamento.year == year:
            m = op.date_primeiro_pagamento.month - 1
            w = get_week_idx(op.date_primeiro_pagamento.day)
            monthly_payments[m] += p1_brl
            op_monthly_payments[m] += p1_brl
            weekly_payments[m][w] += p1_brl
            op_weekly_payments[m][w] += p1_brl
            
        if op.date_segundo_pagamento and op.date_segundo_pagamento.year == year:
            m = op.date_segundo_pagamento.month - 1
            w = get_week_idx(op.date_segundo_pagamento.day)
            monthly_payments[m] += p2_brl
            op_monthly_payments[m] += p2_brl
            weekly_payments[m][w] += p2_brl
            op_weekly_payments[m][w] += p2_brl
            
        if op.date_nacionalizacao and op.date_nacionalizacao.year == year:
            m = op.date_nacionalizacao.month - 1
            w = get_week_idx(op.date_nacionalizacao.day)
            monthly_payments[m] += nac_brl
            op_monthly_payments[m] += nac_brl
            weekly_payments[m][w] += nac_brl
            op_weekly_payments[m][w] += nac_brl
            
        operations_breakdown.append({
            "operation_name": op.name,
            "monthly_payments": op_monthly_payments,
            "weekly_payments": op_weekly_payments
        })
            
    return {
        "monthly_payments": monthly_payments,
        "weekly_payments": weekly_payments,
        "operations_breakdown": operations_breakdown
    }
