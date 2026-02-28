import json
from typing import List, Optional
from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from fastapi.responses import FileResponse
import shutil
from pathlib import Path
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_async_session
from .models import FinancialPosting, PostingStatus, PostingType, FinancialCategory
from .schemas import PostingCreate, PostingRead, PostingUpdate, Attachment, CategoryCreate, CategoryRead, CategoryUpdate
from .services import FinanceService, CategoryService
from app.core.config import settings

router = APIRouter()

UPLOAD_DIR = Path("uploads/finance")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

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
    except (json.JSONDecodeError, TypeError, KeyError):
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

# Category Routes

@router.post("/categories", response_model=CategoryRead)
async def create_category(
    category_in: CategoryCreate,
    session: AsyncSession = Depends(get_async_session)
):
    return await CategoryService.create_category(session, category_in)

@router.get("/categories", response_model=List[CategoryRead])
async def list_categories(
    session: AsyncSession = Depends(get_async_session)
):
    return await CategoryService.list_categories(session)

@router.get("/categories/{category_id}", response_model=CategoryRead)
async def get_category(
    category_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    category = await CategoryService.get_category(session, category_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    return category

@router.put("/categories/{category_id}", response_model=CategoryRead)
async def update_category(
    category_id: int,
    category_in: CategoryUpdate,
    session: AsyncSession = Depends(get_async_session)
):
    category = await CategoryService.get_category(session, category_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    
    return await CategoryService.update_category(session, category, category_in)

@router.delete("/categories/{category_id}")
async def delete_category(
    category_id: int,
    session: AsyncSession = Depends(get_async_session)
):
    category = await CategoryService.get_category(session, category_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    
    await CategoryService.delete_category(session, category)
    return {"message": "Category deleted successfully"}

import re

@router.post("/upload", response_model=Attachment)
async def upload_file(
    file: UploadFile = File(...)
):
    ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".xlsx", ".csv"}
    MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, f"Extensão {ext} não permitida")

    # Read the file content to verify size, then reset position
    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(400, "Arquivo excede o tamanho máximo de 10MB")
    await file.seek(0)

    # Sanitize filename
    safe_filename = re.sub(r'[^a-zA-Z0-9_\-\.]', '_', file.filename)

    # Create unique filename to avoid collisions
    timestamp = int(datetime.utcnow().timestamp())
    filename = f"{timestamp}_{safe_filename}"
    file_path = UPLOAD_DIR / filename
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # Return full URL or relative path depending on how frontend consumes it
    # Assuming standard API proxying or direct access.
    # We return the API path to serve it back.
    return Attachment(name=file.filename, url=f"{settings.API_V1_STR}/finance/uploads/{filename}")

@router.get("/uploads/{filename}")
async def get_uploaded_file(filename: str):
    file_path = UPLOAD_DIR / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)
