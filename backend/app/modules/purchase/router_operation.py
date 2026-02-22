from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.purchase.models import ImportOperation, PurchaseOrder
from app.modules.purchase.schemas import (
    ImportOperationBase, ImportOperationUpdate, ImportOperationResponse, PurchaseOrderResponse
)

from sqlalchemy.orm import selectinload
from app.modules.purchase.service import recalculate_order

# Prefix handled in main.py
router = APIRouter(tags=["Purchase Operations"])

@router.get("", response_model=List[ImportOperationResponse])
async def list_operations(db: AsyncSession = Depends(get_async_session)):
    stmt = select(ImportOperation).options(
        selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items)
    ).order_by(ImportOperation.created_at.desc())
    result = await db.execute(stmt)
    return result.scalars().all()

@router.post("", response_model=ImportOperationResponse)
async def create_operation(operation: ImportOperationBase, db: AsyncSession = Depends(get_async_session)):
    db_operation = ImportOperation(**operation.dict())
    db.add(db_operation)
    await db.commit()
    await db.refresh(db_operation)
    
    # Fix MissingGreenlet: Reload with relationships
    stmt = select(ImportOperation).where(ImportOperation.id == db_operation.id).options(
        selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items)
    )
    result = await db.execute(stmt)
    db_operation = result.scalars().first()
    
    return db_operation

@router.get("/{operation_id}", response_model=ImportOperationResponse)
async def get_operation(operation_id: int, db: AsyncSession = Depends(get_async_session)):
    stmt = select(ImportOperation).where(ImportOperation.id == operation_id).options(
        selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items)
    )
    result = await db.execute(stmt)
    operation = result.scalars().first()
    if not operation:
        raise HTTPException(status_code=404, detail="Operation not found")
    return operation

@router.patch("/{operation_id}", response_model=ImportOperationResponse)
async def update_operation(operation_id: int, operation_update: ImportOperationUpdate, db: AsyncSession = Depends(get_async_session)):
    stmt = select(ImportOperation).where(ImportOperation.id == operation_id).options(
        selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items)
    )
    result = await db.execute(stmt)
    db_operation = result.scalars().first()
    
    if not db_operation:
        raise HTTPException(status_code=404, detail="Operation not found")
    
    operation_data = operation_update.dict(exclude_unset=True)
    for key, value in operation_data.items():
        setattr(db_operation, key, value)
        
    db.add(db_operation)
    await db.commit()
    
    # Recalculate child containers to reflect updated operation values
    if hasattr(db_operation, "containers") and db_operation.containers:
        for container in db_operation.containers:
            await recalculate_order(db, container.id)
    
    # Fix MissingGreenlet: Reload with relationships
    stmt = select(ImportOperation).where(ImportOperation.id == db_operation.id).options(
        selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items)
    )
    result = await db.execute(stmt)
    db_operation = result.scalars().first()
    
    return db_operation

@router.delete("/{operation_id}")
async def delete_operation(operation_id: int, db: AsyncSession = Depends(get_async_session)):
    db_operation = await db.get(ImportOperation, operation_id)
    if not db_operation:
        raise HTTPException(status_code=404, detail="Operation not found")
    
    await db.delete(db_operation)
    await db.commit()
    return {"ok": True}

# Endpoint to Link Container to Operation
@router.post("/{operation_id}/containers/{container_id}")
async def link_container(operation_id: int, container_id: int, db: AsyncSession = Depends(get_async_session)):
    operation = await db.get(ImportOperation, operation_id)
    if not operation:
        raise HTTPException(status_code=404, detail="Operation not found")
    
    container = await db.get(PurchaseOrder, container_id)
    if not container:
        raise HTTPException(status_code=404, detail="Container not found")
    
    container.operation_id = operation_id
    db.add(container)
    await db.commit()
    
    # Recalculate container costs now that it is linked to an operation
    await recalculate_order(db, container_id)
    
    return {"ok": True}


from fastapi import UploadFile, File as FastAPIFile
from fastapi.responses import FileResponse
from pathlib import Path
import shutil
from app.modules.purchase.models import OperationDefinitiveCost, OperationDocument
from app.core.config import settings
from datetime import datetime

PURCHASE_UPLOAD_DIR = Path('uploads/purchase')
PURCHASE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# --- Definitive Costs ---

@router.get('/{operation_id}/definitive-costs')
async def get_definitive_costs(operation_id: int, db: AsyncSession = Depends(get_async_session)):
    stmt = select(OperationDefinitiveCost).where(OperationDefinitiveCost.operation_id == operation_id)
    result = await db.execute(stmt)
    costs = result.scalars().first()
    if not costs:
        return OperationDefinitiveCost(operation_id=operation_id).model_dump()
    return costs

@router.put('/{operation_id}/definitive-costs')
async def upsert_definitive_costs(operation_id: int, body: dict, db: AsyncSession = Depends(get_async_session)):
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
    return costs


# --- Document Uploads ---

@router.get('/{operation_id}/documents')
async def list_documents(operation_id: int, db: AsyncSession = Depends(get_async_session)):
    stmt = select(OperationDocument).where(OperationDocument.operation_id == operation_id).order_by(OperationDocument.uploaded_at.desc())
    result = await db.execute(stmt)
    return result.scalars().all()

@router.post('/{operation_id}/documents/upload')
async def upload_document(
    operation_id: int,
    doc_type: str,
    file: UploadFile = FastAPIFile(...),
    db: AsyncSession = Depends(get_async_session)
):
    timestamp = int(datetime.utcnow().timestamp())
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
async def serve_document(filename: str):
    file_path = PURCHASE_UPLOAD_DIR / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail='File not found')
    return FileResponse(file_path)

@router.delete('/documents/{document_id}')
async def delete_document(document_id: int, db: AsyncSession = Depends(get_async_session)):
    doc = await db.get(OperationDocument, document_id)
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
