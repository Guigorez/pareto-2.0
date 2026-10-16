import asyncio
import contextlib
from datetime import timezone
import json
import logging
import time
from typing import List, Optional
from urllib.parse import urlparse

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy import case, func, select, text, delete, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.company import Company
from app.core.dependencies import get_tenant_db as get_async_session
from app.core.config import settings
from app.core.database import async_session_factory
from app.core.superuser import is_explicit_superuser_email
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
    OperationNoteCountsResponse,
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

from .routers.items import (
    router as items_router,
    _operation_item_audit_snapshot,
)
from .routers.documents import (
    router as documents_router,
    PURCHASE_UPLOAD_DIR,
)
from .routers.notes import (
    router as notes_router,
    _get_users_profile_map,
    _operation_note_response,
    _note_event,
    check_user_operation_access,
    create_note,
    get_notes_counts,
    list_mentionable_users,
    list_notes,
    operation_notes_websocket,
    update_note,
    delete_note,
)

# Prefix handled in main.py
router = APIRouter(tags=["Purchase Operations"])
router.include_router(items_router)
router.include_router(documents_router)
router.include_router(notes_router)
logger = logging.getLogger(__name__)


def _operation_audit_snapshot(operation) -> dict:
    return {
        "name": operation.name,
        "status": operation.status,
        "container_type": operation.container_type,
        "calculation_mode": operation.calculation_mode,
        "invoice_number": operation.invoice_number,
        "exchange_rate": operation.exchange_rate,
        "dispatch_company": getattr(operation, "dispatch_company", None),
        "dispatch_assessor": getattr(operation, "dispatch_assessor", None),
        "dispatch_port": getattr(operation, "dispatch_port", None),
        "dispatch_destination": getattr(operation, "dispatch_destination", None),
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


async def _get_company_user_ids(db: AsyncSession, company_id: int) -> set[str]:
    """Return the set of user IDs that belong to the given company directly or via team."""
    try:
        query = text("""
            SELECT uc.user_id FROM user_companies uc WHERE uc.company_id = :company_id
            UNION
            SELECT tm.user_id FROM team_members tm
            JOIN team_companies tc ON tc.team_id = tm.team_id
            WHERE tc.company_id = :company_id
        """)
        result = await db.execute(query, {"company_id": company_id})
        return {str(row[0]) for row in result.fetchall() if row[0]}
    except Exception as e:
        logger.warning(f"Error querying company user IDs: {e}")
        return set()


ACCESS_REVALIDATION_INTERVAL_SECONDS = 30.0


async def check_user_operation_access(
    db: AsyncSession,
    user_id: str,
    company_id: int,
    operation_id: int,
    require_manage: bool = False,
) -> bool:
    """Check if the user is currently authorized to access the operation and company.

    Returns False if the user does not exist, is inactive, has been removed from the company,
    or lacks the required capabilities for this scope.
    """
    op_stmt = select(ImportOperation.id).where(
        ImportOperation.id == operation_id,
        ImportOperation.company_id == company_id,
    )
    op_res = await db.execute(op_stmt)
    if op_res.scalar_one_or_none() is None:
        return False

    try:
        user_query = text('SELECT email, is_active FROM "user" WHERE id = :user_id')
        user_res = await db.execute(user_query, {"user_id": user_id})
        row = user_res.fetchone()
    except Exception:
        await db.rollback()
        user_query = text('SELECT email FROM "user" WHERE id = :user_id')
        user_res = await db.execute(user_query, {"user_id": user_id})
        row = user_res.fetchone()
        if row:
            row = (row[0], True)

    if not row:
        if settings.ENV == "development" and (str(user_id).startswith("dev_") or user_id == "user_dev_clerk_id"):
            return True
        return False
    email, is_active = row[0], row[1]
    if is_active is False or is_active == 0:
        return False
    if email and is_explicit_superuser_email(email):
        return True

    company_users = await _get_company_user_ids(db, company_id)
    if str(user_id) not in company_users:
        return False

    try:
        from app.modules.organization.access_service import resolve_effective_access

        access = await resolve_effective_access(
            db,
            company_id=company_id,
            user_id=str(user_id),
        )
        required_capabilities = (
            ["procurement.notes_manage", "procurement.operations_manage"]
            if require_manage
            else ["procurement.view", "procurement.notes_manage", "procurement.operations_manage"]
        )
        for cap in required_capabilities:
            if access.allows(cap, target_scope="company"):
                return True
            if any(
                access.allows(cap, target_scope="team", target_team_id=t)
                for t in access.team_ids
            ):
                return True
        return False
    except Exception as exc:
        logger.error(
            f"Erro ao resolver autorização do usuário {user_id} para operação {operation_id}: {exc}"
        )
        return False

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

    if operation_data.get("calculation_mode") == "preco_definitivo":
        stmt_def = select(OperationDefinitiveCost).where(OperationDefinitiveCost.operation_id == operation_id)
        res_def = await db.execute(stmt_def)
        def_costs = res_def.scalars().first()
        def_total = service.calculate_definitive_total(def_costs) if def_costs else 0.0
        if def_total <= 0:
            raise HTTPException(
                status_code=400,
                detail="Não é possível ativar o Preço Definitivo: nenhum custo definitivo cadastrado para esta operação."
            )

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
