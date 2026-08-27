from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session
from app.core.time import utcnow
from app.modules.refunds.models import Refund
from app.modules.refunds.schemas import (
    RefundCreate,
    RefundResponse,
    RefundStats,
    RefundUpdate,
)

router = APIRouter()

@router.post("/", response_model=RefundResponse)
async def create_refund(
    refund_in: RefundCreate,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """
    Create a new refund request.
    """
    # Create new refund
    db_refund = Refund(
        company_id=request.state.company["id"],
        order_id=refund_in.order_id,
        customer_name=refund_in.customer_name,
        product_name=refund_in.product_name,
        sku=refund_in.sku,
        amount=refund_in.amount,
        reason=refund_in.reason,
        details=refund_in.details,
        request_date=refund_in.request_date or utcnow(),
        status="PENDING"
    )
    
    db.add(db_refund)
    await db.commit()
    await db.refresh(db_refund)
    
    return db_refund

@router.get("/", response_model=List[RefundResponse])
async def list_refunds(
    request: Request,
    skip: int = 0,
    limit: int = 100,
    status: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: AsyncSession = Depends(get_async_session)
):
    """
    List refunds with optional status and date range filters.
    """
    query = select(Refund).where(
        Refund.company_id == request.state.company["id"]
    ).order_by(desc(Refund.request_date))
    
    if status:
        query = query.where(Refund.status == status)
    if start_date:
        query = query.where(Refund.request_date >= start_date)
    if end_date:
        query = query.where(Refund.request_date <= end_date)
        
    query = query.offset(skip).limit(limit)
    
    result = await db.execute(query)
    return result.scalars().all()

@router.get("/stats", response_model=RefundStats)
async def get_refund_stats(
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """
    Get refund statistics (volume, count, ticket).
    """
    now = utcnow()
    current_period_start = now - timedelta(days=30)
    previous_period_start = now - timedelta(days=60)
    trend_query = select(
        func.coalesce(
            func.sum(Refund.amount).filter(
                Refund.request_date >= current_period_start,
                Refund.request_date < now,
            ),
            0.0,
        ),
        func.coalesce(
            func.sum(Refund.amount).filter(
                Refund.request_date >= previous_period_start,
                Refund.request_date < current_period_start,
            ),
            0.0,
        ),
    ).where(Refund.company_id == request.state.company["id"])
    current_volume, previous_volume = (await db.execute(trend_query)).one()
    volume_trend = (
        ((float(current_volume) - float(previous_volume)) / float(previous_volume)) * 100
        if previous_volume
        else 0.0
    )
    
    # Calculate aggregate stats
    stats_query = select(
        func.sum(Refund.amount).label("volume"),
        func.count(Refund.id).label("count"),
        func.avg(Refund.amount).label("ticket")
    ).where(Refund.company_id == request.state.company["id"])
    
    stats = await db.execute(stats_query)
    volume, count, ticket = stats.first() or (0.0, 0, 0.0)
    
    # Count pending
    pending_query = select(func.count(Refund.id)).where(
        Refund.company_id == request.state.company["id"],
        Refund.status == "PENDING",
    )
    pending = await db.execute(pending_query)
    pending_count = pending.scalar() or 0
    
    return RefundStats(
        volume=volume or 0.0,
        volume_trend=volume_trend,
        requests_count=count or 0,
        pending_count=pending_count,
        average_ticket=ticket or 0.0
    )

@router.patch("/{refund_id}", response_model=RefundResponse)
async def update_refund(
    refund_id: int,
    refund_update: RefundUpdate,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """
    Update a refund status or details.
    """
    query = select(Refund).where(
        Refund.id == refund_id,
        Refund.company_id == request.state.company["id"],
    )
    result = await db.execute(query)
    db_refund = result.scalars().first()
    
    if not db_refund:
        raise HTTPException(status_code=404, detail="Refund not found")
        
    update_data = refund_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_refund, field, value)
        
    await db.commit()
    await db.refresh(db_refund)
    
    return db_refund

@router.delete("/{refund_id}")
async def delete_refund(
    refund_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
):
    """
    Delete a refund request.
    """
    query = select(Refund).where(
        Refund.id == refund_id,
        Refund.company_id == request.state.company["id"],
    )
    result = await db.execute(query)
    db_refund = result.scalars().first()
    
    if not db_refund:
        raise HTTPException(status_code=404, detail="Refund not found")
        
    await db.delete(db_refund)
    await db.commit()
    
    return {"message": "Refund deleted successfully"}

@router.get("/analytics/offenders")
async def get_refund_offenders(
    request: Request,
    limit: int = 5,
    db: AsyncSession = Depends(get_async_session)
):
    """
    Get top products with most refunds (Pareto Analysis).
    """
    query = (
        select(
            Refund.product_name,
            func.count(Refund.id).label("count"),
            func.sum(Refund.amount).label("total_amount")
        )
        .where(
            Refund.company_id == request.state.company["id"],
            Refund.product_name.is_not(None),
        )
        .group_by(Refund.product_name)
        .order_by(desc("total_amount"))
        .limit(limit)
    )
    
    result = await db.execute(query)
    rows = result.all()
    
    return [
        {
            "product_name": row.product_name,
            "count": row.count,
            "total_amount": row.total_amount
        }
        for row in rows
    ]
