import json
import shutil
from datetime import date, datetime
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.sales.product_filters import is_animoshop_company

from .models import FinancialPosting, PostingStatus, PostingType
from .schemas import (
    Attachment,
    CategoryCreate,
    CategoryRead,
    CategoryUpdate,
    DRESubcategoryCreate,
    DRESubcategoryRead,
    DRESubcategoryUpdate,
    PostingCreate,
    PostingRead,
    PostingUpdate,
)
from .services import CategoryService, FinanceService
from .dre_schemas import DREResponse, DREComparativeResponse
from .dre_service import DREService

router = APIRouter()

UPLOAD_DIR = Path("uploads/finance")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

def _map_to_schema(posting: FinancialPosting, category_map: Dict[int, str]) -> PostingRead:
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

    # Populate denormalized category_name
    cat_id = posting.category_id
    data["category_name"] = category_map.get(cat_id) if cat_id is not None else None

    return PostingRead(**data)

@router.post("/postings", response_model=PostingRead)
async def create_posting(
    request: Request,
    posting_in: PostingCreate,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    posting = await FinanceService.create_posting(session, posting_in, company_id)
    category_map = await FinanceService.get_category_map(session, company_id)
    return _map_to_schema(posting, category_map)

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
    category_map = await FinanceService.get_category_map(session, company_id)
    return [_map_to_schema(p, category_map) for p in postings]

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
    category_map = await FinanceService.get_category_map(session, company_id)
    return _map_to_schema(posting, category_map)

@router.get("/postings/recurrence/{recurrence_id}", response_model=List[PostingRead])
async def list_recurrence(
    request: Request,
    recurrence_id: str,
    session: AsyncSession = Depends(get_async_session)
):
    company_id = request.state.company["id"]
    postings = await FinanceService.list_by_recurrence(session, recurrence_id, company_id)
    category_map = await FinanceService.get_category_map(session, company_id)
    return [_map_to_schema(p, category_map) for p in postings]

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
    category_map = await FinanceService.get_category_map(session, company_id)
    return _map_to_schema(updated_posting, category_map)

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


@router.get("/dre/subcategories", response_model=List[DRESubcategoryRead])
async def list_dre_subcategories(
    request: Request,
    session: AsyncSession = Depends(get_async_session),
):
    company_id = request.state.company["id"]
    return await FinanceService.list_dre_subcategories(session, company_id)


@router.post("/dre/subcategories", response_model=DRESubcategoryRead)
async def create_dre_subcategory(
    request: Request,
    payload: DRESubcategoryCreate,
    session: AsyncSession = Depends(get_async_session),
):
    company_id = request.state.company["id"]
    return await FinanceService.create_dre_subcategory(session, company_id, payload)


@router.put("/dre/subcategories/{subcategory_id}", response_model=DRESubcategoryRead)
async def update_dre_subcategory(
    request: Request,
    subcategory_id: int,
    payload: DRESubcategoryUpdate,
    session: AsyncSession = Depends(get_async_session),
):
    company_id = request.state.company["id"]
    item = await FinanceService.get_dre_subcategory(session, company_id, subcategory_id)
    if not item:
        raise HTTPException(status_code=404, detail="DRE subcategory not found")
    return await FinanceService.update_dre_subcategory(session, item, payload)


@router.delete("/dre/subcategories/{subcategory_id}")
async def delete_dre_subcategory(
    request: Request,
    subcategory_id: int,
    session: AsyncSession = Depends(get_async_session),
):
    company_id = request.state.company["id"]
    item = await FinanceService.get_dre_subcategory(session, company_id, subcategory_id)
    if not item:
        raise HTTPException(status_code=404, detail="DRE subcategory not found")
    await FinanceService.delete_dre_subcategory(session, item)
    return {"message": "DRE subcategory deleted successfully"}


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
    print(f"[DEBUG] PUT /categories/{category_id} | company_id={company_id}")
    category = await CategoryService.get_category(session, category_id, company_id)
    if not category:
        print(f"[DEBUG] Category {category_id} not found for company {company_id}")
        raise HTTPException(status_code=404, detail="Category not found")
    
    print(f"[DEBUG] Updating category {category_id} with: {category_in}")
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

# DRE Endpoints

@router.get("/dre", response_model=DREResponse)
async def get_dre(
    request: Request,
    year: Optional[int] = None,
    month: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    taxes_mode: str = "auto",
    exclude_air_fryer: bool = False,
    session: AsyncSession = Depends(get_async_session),
):
    """
    DRE (income statement) with support for both monthly and custom date ranges.
    Example: GET /finance/dre?year=2025&month=12&taxes_mode=auto
    Example: GET /finance/dre?start_date=2024-04-01&end_date=2024-04-07
    taxes_mode: "auto" | "estimated" | "actual"
    """
    company_id = request.state.company["id"]
    if month is not None and not (1 <= month <= 12):
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="month must be between 1 and 12")
    
    if taxes_mode not in ("auto", "estimated", "actual"):
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="taxes_mode must be 'auto', 'estimated', or 'actual'")
    
    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    return await DREService.get_dre(
        session, company_id, year, month, start_date, end_date, taxes_mode, apply_exclusion
    )


@router.get("/dre/comparative", response_model=DREComparativeResponse)
async def get_dre_comparative(
    request: Request,
    year: int,
    month_start: int = 1,
    month_end: int = 12,
    taxes_mode: str = "auto",
    exclude_air_fryer: bool = False,
    session: AsyncSession = Depends(get_async_session),
):
    """
    Multi-month comparative DRE.
    Example: GET /finance/dre/comparative?year=2025&month_start=1&month_end=12&taxes_mode=auto
    taxes_mode: "auto" | "estimated" | "actual"
    """
    company_id = request.state.company["id"]
    from fastapi import HTTPException
    if not (1 <= month_start <= 12) or not (1 <= month_end <= 12):
        raise HTTPException(status_code=400, detail="month_start and month_end must be between 1 and 12")
    if month_start > month_end:
        raise HTTPException(status_code=400, detail="month_start must be <= month_end")
    if taxes_mode not in ("auto", "estimated", "actual"):
        raise HTTPException(status_code=400, detail="taxes_mode must be 'auto', 'estimated', or 'actual'")
    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    return await DREService.get_dre_comparative(session, company_id, year, month_start, month_end, taxes_mode, apply_exclusion)



@router.post("/upload", response_model=Attachment)
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
):
    company_id = request.state.company["id"]
    
    # M4: Validation
    MAX_SIZE = 5 * 1024 * 1024 # 5MB
    ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}
    
    ext = Path(file.filename).suffix.lower() if file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400, 
            detail=f"Extensão não permitida. Use: {', '.join(ALLOWED_EXTENSIONS)}"
        )
    
    # M2: Isolate by company
    company_dir = UPLOAD_DIR / str(company_id)
    company_dir.mkdir(parents=True, exist_ok=True)
    
    timestamp = int(datetime.utcnow().timestamp())
    safe_filename = file.filename or "upload"
    filename = f"{timestamp}_{safe_filename}"
    file_path = company_dir / filename
    
    size = 0
    with open(file_path, "wb") as buffer:
        while chunk := await file.read(8192):
            size += len(chunk)
            if size > MAX_SIZE:
                buffer.close()
                file_path.unlink()
                raise HTTPException(status_code=400, detail="Arquivo muito grande (máx 5MB)")
            buffer.write(chunk)
            
    return Attachment(
        name=safe_filename, 
        url=f"{settings.API_V1_STR}/finance/uploads/{company_id}/{filename}"
    )

@router.get("/uploads/{company_id}/{filename}")
async def get_uploaded_file(company_id: int, filename: str, request: Request):
    # Security check: User must be in that company
    user_company_id = request.state.company["id"]
    if user_company_id != company_id:
        raise HTTPException(status_code=403, detail="Acesso negado a este arquivo")
        
    file_path = UPLOAD_DIR / str(company_id) / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)
