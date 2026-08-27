import json
import logging
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select, text, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_tenant_db as get_async_session
from app.core.time import utcnow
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
    OperationNoteCreate,
    OperationNoteResponse,
    PurchaseItemCreate,
    PurchaseItemResponse,
    PurchaseItemUpdate,
)
from app.modules.purchase.service import recalculate_order
from app.modules.purchase import service

# Prefix handled in main.py
router = APIRouter(tags=["Purchase Operations"])
logger = logging.getLogger(__name__)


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
    return res.scalars().first()

@router.patch("/{operation_id}/items/{item_id}", response_model=PurchaseItemResponse)
async def update_operation_item(request: Request, operation_id: int, item_id: int, item_update: PurchaseItemUpdate, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    
    op_res = await db.execute(select(ImportOperation).where(ImportOperation.id == operation_id, ImportOperation.company_id == company["id"]))
    if not op_res.scalars().first(): raise HTTPException(status_code=404, detail="Operation not found")
    
    updated = await service.update_purchase_item(db, item_id, item_update, operation_id=operation_id)
    if not updated: raise HTTPException(status_code=404, detail="Item not found")
    
    stmt = select(PurchaseItem).where(
        PurchaseItem.id == item_id,
        PurchaseItem.company_id == company["id"],
    ).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    return res.scalars().first()

@router.delete("/{operation_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_operation_item(request: Request, operation_id: int, item_id: int, keep_in_catalog: bool = False, db: AsyncSession = Depends(get_async_session)):
    company = getattr(request.state, "company", None)
    if not company: raise HTTPException(status_code=401, detail="Empresa não identificada")
    
    op_res = await db.execute(select(ImportOperation).where(ImportOperation.id == operation_id, ImportOperation.company_id == company["id"]))
    if not op_res.scalars().first(): raise HTTPException(status_code=404, detail="Operation not found")
    
    deleted = await service.delete_purchase_item(db, item_id, operation_id=operation_id, keep_in_catalog=keep_in_catalog)
    if not deleted: raise HTTPException(status_code=404, detail="Item not found")
    return None

@router.post("", response_model=ImportOperationResponse)
async def create_operation(request: Request, operation: ImportOperationBase, db: AsyncSession = Depends(get_async_session)):
    company_id = request.state.company["id"]
    op_dict = operation.dict()
    op_dict["company_id"] = company_id
    db_operation = ImportOperation(**op_dict)
    db.add(db_operation)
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
    
    operation_data = operation_update.dict(exclude_unset=True)
    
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
        await db.commit()
    except Exception as e:
        await db.rollback()
        if isinstance(e, HTTPException):
            raise
        logger.exception("Failed to update purchase operation %s", operation_id)
        raise HTTPException(status_code=500, detail="Unable to update operation") from e

    return db_operation

@router.delete("/{operation_id}")
async def delete_operation(request: Request, operation_id: int, db: AsyncSession = Depends(get_async_session)):
    company_id = request.state.company["id"]
    stmt = select(ImportOperation).where(
        ImportOperation.id == operation_id,
        ImportOperation.company_id == company_id
    )
    result = await db.execute(stmt)
    db_operation = result.scalars().first()
    if not db_operation:
        raise HTTPException(status_code=404, detail="Operation not found")
    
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
    await db.commit()
    
    # Recalculate container costs now that it is linked to an operation
    await recalculate_order(db, container_id)
    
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
    await _require_company_operation(db, operation_id, request.state.company["id"])
    stmt = select(OperationDefinitiveCost).where(OperationDefinitiveCost.operation_id == operation_id)
    result = await db.execute(stmt)
    costs = result.scalars().first()
    
    if costs:
        for key, value in body.items():
            if hasattr(costs, key) and key not in ('id', 'operation_id'):
                setattr(costs, key, value)
    else:
        costs = OperationDefinitiveCost(operation_id=operation_id, **{k: v for k, v in body.items() if k not in ('id', 'operation_id')})
        db.add(costs)
    
    await db.commit()
    await db.refresh(costs)

    container_result = await db.execute(
        select(PurchaseOrder.id).where(PurchaseOrder.operation_id == operation_id)
    )
    for container_id in container_result.scalars().all():
        await recalculate_order(db, container_id)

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
    return result.scalars().all()

@router.post('/{operation_id}/notes', response_model=OperationNoteResponse)
async def create_note(
    operation_id: int, 
    note: OperationNoteCreate, 
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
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
        content=note.content,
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

    await db.commit()
    await db.refresh(new_note)
    return new_note

@router.delete('/{operation_id}/notes/{note_id}')
async def delete_note(
    operation_id: int, 
    note_id: int, 
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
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
    await db.commit()
    return {"ok": True}

@router.put('/{operation_id}/notes/{note_id}', response_model=OperationNoteResponse)
async def update_note(
    operation_id: int,
    note_id: int,
    note_data: OperationNoteCreate,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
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

    note.content = note_data.content
    note.mentions = note_data.mentions
    db.add(note)
    await db.commit()
    await db.refresh(note)
    return note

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
