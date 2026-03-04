import json
import shutil
from datetime import date, datetime
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import get_tenant_db as get_async_session

from .models import FinancialPosting, PostingStatus, PostingType
from .schemas import (
    Attachment,
    CategoryCreate,
    CategoryRead,
    CategoryUpdate,
    PostingCreate,
    PostingRead,
    PostingUpdate,
)
from .services import CategoryService, FinanceService

router = APIRouter()

UPLOAD_DIR = Path("uploads/finance")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

def _map_to_schema(posting: FinancialPosting) -> PostingRead:
    # Manual mapping to handle attachments JSON -> List[Attachment]
    data = posting.model_dump()
    try:
        attachments_data = json.loads(posting.attachments)
        if isinstance(attachments_data, list):
           data["attachments"] = [Attachment(**a) if isinstance(a, dict) else a for a in attachments_data]
        else:
           data["attachments"] = []
    except (json.JSONDecodeError, TypeError, KeyError):
        data["attachments"] = []
        
    return PostingRead(**data)

@router.post("/postings", response_model=PostingRead)
async def create_posting(
    request: Request,
    posting_in: PostingCreate,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    posting = await FinanceService.create_posting(session, posting_in, company_id)
    return _map_to_schema(posting)

@router.get("/postings", response_model=List[PostingRead])
async def list_postings(
    request: Request,
    status: Optional[PostingStatus] = None,
    type: Optional[PostingType] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    offset: int = 0,
    limit: int = 50,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    postings = await FinanceService.list_postings(
        session, company_id, status, type, start_date, end_date, offset, limit
    )
    return [_map_to_schema(p) for p in postings]

@router.get("/postings/{posting_id}", response_model=PostingRead)
async def get_posting(
    request: Request,
    posting_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    return _map_to_schema(posting)

@router.get("/postings/recurrence/{recurrence_id}", response_model=List[PostingRead])
async def list_recurrence(
    request: Request,
    recurrence_id: str,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    from sqlmodel import select
    query = select(FinancialPosting).where(
        FinancialPosting.recurrence_id == recurrence_id,
        FinancialPosting.company_id == company_id
    )
    result = await session.execute(query)
    postings = result.scalars().all()
    return [_map_to_schema(p) for p in postings]

@router.put("/postings/{posting_id}", response_model=PostingRead)
async def update_posting(
    request: Request,
    posting_id: int,
    posting_in: PostingUpdate,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    
    updated_posting = await FinanceService.update_posting(session, posting, posting_in)
    return _map_to_schema(updated_posting)

@router.delete("/postings/{posting_id}")
async def delete_posting(
    request: Request,
    posting_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    posting = await FinanceService.get_posting(session, posting_id, company_id)
    if not posting:
        raise HTTPException(status_code=404, detail="Posting not found")
    
    await FinanceService.delete_posting(session, posting)
    return {"message": "Posting deleted successfully"}

# Category Routes

@router.post("/categories", response_model=CategoryRead)
async def create_category(
    request: Request,
    category_in: CategoryCreate,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    return await CategoryService.create_category(session, category_in, company_id)


@router.get("/categories", response_model=List[CategoryRead])
async def list_categories(
    request: Request,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    return await CategoryService.list_categories(session, company_id)


@router.get("/categories/{category_id}", response_model=CategoryRead)
async def get_category(
    request: Request,
    category_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    category = await CategoryService.get_category(session, category_id, company_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    return category


@router.put("/categories/{category_id}", response_model=CategoryRead)
async def update_category(
    request: Request,
    category_id: int,
    category_in: CategoryUpdate,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    category = await CategoryService.get_category(session, category_id, company_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    
    return await CategoryService.update_category(session, category, category_in)


@router.delete("/categories/{category_id}")
async def delete_category(
    request: Request,
    category_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    category = await CategoryService.get_category(session, category_id, company_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    
    await CategoryService.delete_category(session, category)
    return {"message": "Category deleted successfully"}


from app.core.deps import get_current_active_superuser

@router.post("/upload", response_model=Attachment)
async def upload_file(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_active_superuser)
):
    timestamp = int(datetime.utcnow().timestamp())
    filename = f"{timestamp}_{file.filename}"
    file_path = UPLOAD_DIR / filename
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    return Attachment(name=file.filename, url=f"{settings.API_V1_STR}/finance/uploads/{filename}")

@router.get("/uploads/{filename}")
async def get_uploaded_file(filename: str):
    file_path = UPLOAD_DIR / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)
