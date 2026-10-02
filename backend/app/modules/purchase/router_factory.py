from typing import List
from fastapi import APIRouter, Depends, HTTPException, status, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.purchase.access import require_procurement_capability
from app.core.time import utcnow
from app.modules.purchase.models import SupplierFactory, MoldFactory
from app.modules.purchase.schemas import (
    SupplierFactoryCreate, SupplierFactoryUpdate, SupplierFactoryResponse,
    MoldFactoryCreate, MoldFactoryUpdate, MoldFactoryResponse
)

router = APIRouter()

@router.get("/factories", response_model=List[SupplierFactoryResponse])
async def list_factories(
    request: Request,
    skip: int = 0, 
    limit: int = 100,
    search: str = Query(None, description="Search by name"),
    db: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    query = select(SupplierFactory).where(SupplierFactory.company_id == company_id)
    if search:
        query = query.where(SupplierFactory.name.ilike(f"%{search}%"))
    query = query.offset(skip).limit(limit)
    result = await db.execute(query)
    return result.scalars().all()

@router.post("/factories", response_model=SupplierFactoryResponse, status_code=status.HTTP_201_CREATED)
async def create_factory(request: Request, factory_in: SupplierFactoryCreate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.factories_manage")
    company_id = request.state.company["id"]
    payload = factory_in.model_dump()
    payload["company_id"] = company_id
    db_factory = SupplierFactory(**payload)
    db.add(db_factory)
    await db.commit()
    await db.refresh(db_factory)
    return db_factory

@router.get("/factories/{factory_id}", response_model=SupplierFactoryResponse)
async def get_factory(request: Request, factory_id: int, db: AsyncSession = Depends(get_async_session)):
    company_id = request.state.company["id"]
    result = await db.execute(
        select(SupplierFactory).where(
            SupplierFactory.id == factory_id,
            SupplierFactory.company_id == company_id
        )
    )
    factory = result.scalars().first()
    if not factory:
        raise HTTPException(status_code=404, detail="Factory not found")
    return factory

@router.put("/factories/{factory_id}", response_model=SupplierFactoryResponse)
async def update_factory(
    request: Request,
    factory_id: int, 
    factory_in: SupplierFactoryUpdate, 
    db: AsyncSession = Depends(get_async_session)
):
    await require_procurement_capability(request, db, "procurement.factories_manage")
    company_id = request.state.company["id"]
    result = await db.execute(
        select(SupplierFactory).where(
            SupplierFactory.id == factory_id,
            SupplierFactory.company_id == company_id
        )
    )
    db_factory = result.scalars().first()
    if not db_factory:
        raise HTTPException(status_code=404, detail="Factory not found")
    
    update_data = factory_in.model_dump(exclude_unset=True)
    update_data.pop("company_id", None)
    for key, value in update_data.items():
        setattr(db_factory, key, value)
        
    db_factory.updated_at = utcnow()
    
    db.add(db_factory)
    await db.commit()
    await db.refresh(db_factory)
    return db_factory

@router.delete("/factories/{factory_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_factory(request: Request, factory_id: int, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.factories_manage")
    company_id = request.state.company["id"]
    result = await db.execute(
        select(SupplierFactory).where(
            SupplierFactory.id == factory_id,
            SupplierFactory.company_id == company_id
        )
    )
    factory = result.scalars().first()
    if not factory:
        raise HTTPException(status_code=404, detail="Factory not found")
    
    await db.delete(factory)
    await db.commit()
    return None

# --- Mold Factory Routes ---
@router.get("/mold-factories", response_model=List[MoldFactoryResponse])
async def list_mold_factories(
    request: Request,
    skip: int = 0, 
    limit: int = 100,
    search: str = Query(None, description="Search by name"),
    db: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    query = select(MoldFactory).where(MoldFactory.company_id == company_id)
    if search:
        query = query.where(MoldFactory.name.ilike(f"%{search}%"))
    query = query.offset(skip).limit(limit)
    result = await db.execute(query)
    return result.scalars().all()

@router.post("/mold-factories", response_model=MoldFactoryResponse, status_code=status.HTTP_201_CREATED)
async def create_mold_factory(request: Request, factory_in: MoldFactoryCreate, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.factories_manage")
    company_id = request.state.company["id"]
    payload = factory_in.model_dump()
    payload["company_id"] = company_id
    db_factory = MoldFactory(**payload)
    db.add(db_factory)
    await db.commit()
    await db.refresh(db_factory)
    return db_factory

@router.get("/mold-factories/{factory_id}", response_model=MoldFactoryResponse)
async def get_mold_factory(request: Request, factory_id: int, db: AsyncSession = Depends(get_async_session)):
    company_id = request.state.company["id"]
    result = await db.execute(
        select(MoldFactory).where(
            MoldFactory.id == factory_id,
            MoldFactory.company_id == company_id
        )
    )
    factory = result.scalars().first()
    if not factory:
        raise HTTPException(status_code=404, detail="Mold Factory not found")
    return factory

@router.put("/mold-factories/{factory_id}", response_model=MoldFactoryResponse)
async def update_mold_factory(
    request: Request,
    factory_id: int,
    factory_in: MoldFactoryUpdate, 
    db: AsyncSession = Depends(get_async_session)
):
    await require_procurement_capability(request, db, "procurement.factories_manage")
    company_id = request.state.company["id"]
    result = await db.execute(
        select(MoldFactory).where(
            MoldFactory.id == factory_id,
            MoldFactory.company_id == company_id
        )
    )
    db_factory = result.scalars().first()
    if not db_factory:
        raise HTTPException(status_code=404, detail="Mold Factory not found")
    
    update_data = factory_in.model_dump(exclude_unset=True)
    update_data.pop("company_id", None)
    for key, value in update_data.items():
        setattr(db_factory, key, value)
        
    db.add(db_factory)
    await db.commit()
    await db.refresh(db_factory)
    return db_factory

@router.delete("/mold-factories/{factory_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_mold_factory(request: Request, factory_id: int, db: AsyncSession = Depends(get_async_session)):
    await require_procurement_capability(request, db, "procurement.factories_manage")
    company_id = request.state.company["id"]
    result = await db.execute(
        select(MoldFactory).where(
            MoldFactory.id == factory_id,
            MoldFactory.company_id == company_id
        )
    )
    factory = result.scalars().first()
    if not factory:
        raise HTTPException(status_code=404, detail="Mold Factory not found")
    
    await db.delete(factory)
    await db.commit()
    return None
