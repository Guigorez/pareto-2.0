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
        selectinload(ImportOperation.containers)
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
        selectinload(ImportOperation.containers)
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
    await db.refresh(db_operation)
    
    # Fix MissingGreenlet: Reload with relationships
    stmt = select(ImportOperation).where(ImportOperation.id == db_operation.id).options(
        selectinload(ImportOperation.containers)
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
    return {"ok": True}
