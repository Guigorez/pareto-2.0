import json
from typing import List, Optional
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_async_session
from .models import FinancialPosting, PostingStatus, PostingType
from .schemas import PostingCreate, PostingRead, PostingUpdate, Attachment
from .services import FinanceService

router = APIRouter()

def _map_to_schema(posting: FinancialPosting) -> PostingRead:
    # Manual mapping to handle attachments JSON -> List[Attachment]
    data = posting.model_dump()
    try:
        attachments_data = json.loads(posting.attachments)
        # attachments_data should be a list of dicts
        if isinstance(attachments_data, list):
           data["attachments"] = [Attachment(**a) if isinstance(a, dict) else a for a in attachments_data]
        else:
           data["attachments"] = []
    except:
        data["attachments"] = []
        
    return PostingRead(**data)

@router.post("/postings", response_model=PostingRead)
async def create_posting(
    posting_in: PostingCreate,
    session: AsyncSession = Depends(get_async_session)
):
    posting = await FinanceService.create_posting(session, posting_in)
    return _map_to_schema(posting)

@router.get("/postings", response_model=List[PostingRead])
async def list_postings(
    status: Optional[PostingStatus] = None,
    type: Optional[PostingType] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    offset: int = 0,
    limit: int = 50,
    session: AsyncSession = Depends(get_async_session)
):
    postings = await FinanceService.list_postings(
        session, status, type, start_date, end_date, offset, limit
    )
    return [_map_to_schema(p) for p in postings]

@router.get("/postings/{posting_id}", response_model=PostingRead)
async def get_posting(
    posting_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    posting = await FinanceService.get_posting(session, posting_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    return _map_to_schema(posting)

@router.get("/postings/recurrence/{recurrence_id}", response_model=List[PostingRead])
async def list_recurrence(
    recurrence_id: str,
    session: AsyncSession = Depends(get_async_session)
):
    # This is a new helper for recurrence if needed
    from sqlmodel import select
    query = select(FinancialPosting).where(FinancialPosting.recurrence_id == recurrence_id)
    result = await session.execute(query)
    postings = result.scalars().all()
    return [_map_to_schema(p) for p in postings]

@router.put("/postings/{posting_id}", response_model=PostingRead)
async def update_posting(
    posting_id: int,
    posting_in: PostingUpdate,
    session: AsyncSession = Depends(get_async_session)
):
    posting = await FinanceService.get_posting(session, posting_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    
    updated_posting = await FinanceService.update_posting(session, posting, posting_in)
    return _map_to_schema(updated_posting)

@router.delete("/postings/{posting_id}")
async def delete_posting(
    posting_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    posting = await FinanceService.get_posting(session, posting_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    
    await FinanceService.delete_posting(session, posting)
    return {"message": "Posting deleted successfully"}
