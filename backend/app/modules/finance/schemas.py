from datetime import date, datetime
from decimal import Decimal
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, field_validator

from .models import PostingStatus, PostingType

SYSTEM_DRE_SUBCATEGORIES: set[str] = {
    "impostos_real",
}


class CategoryBase(BaseModel):
    name: str
    color: str = "#64748b"
    description: Optional[str] = None


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(BaseModel):
    name: Optional[str] = None
    color: Optional[str] = None
    description: Optional[str] = None


class CategoryRead(CategoryBase):
    id: int
    created_at: datetime
    updated_at: datetime


class Attachment(BaseModel):
    name: str
    url: str


class PostingBase(BaseModel):
    type: PostingType
    title: str
    category_id: Optional[int] = None
    dre_subcategory: Optional[str] = None
    competence_date: Optional[date] = None
    due_date: date
    payment_date: Optional[date] = None
    amount: Decimal
    fines: Decimal = Decimal("0.0")
    interest: Decimal = Decimal("0.0")
    status: PostingStatus = PostingStatus.PENDING
    barcode: Optional[str] = None
    beneficiary: str
    payment_method: Optional[str] = None
    payment_pix_key: Optional[str] = None
    payment_bank: Optional[str] = None
    payment_agency: Optional[str] = None
    payment_account: Optional[str] = None
    observation: Optional[str] = None
    attachments: List[Attachment] = []

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, v: Decimal) -> Decimal:
        if v < 0:
            raise ValueError("amount must be >= 0")
        return v

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        if len(v) < 1 or len(v) > 200:
            raise ValueError("title must be between 1 and 200 characters")
        return v

    @field_validator("beneficiary")
    @classmethod
    def validate_beneficiary(cls, v: str) -> str:
        if len(v) < 1:
            raise ValueError("beneficiary must be at least 1 character")
        return v


class RecurrenceCreate(BaseModel):
    count: int
    period: str = "monthly"

    @field_validator("count")
    @classmethod
    def validate_count(cls, v: int) -> int:
        if v < 1 or v > 60:
            raise ValueError("recurrence count must be between 1 and 60")
        return v


class PostingCreate(PostingBase):
    recurrence: Optional[RecurrenceCreate] = None


class PostingUpdate(BaseModel):
    type: Optional[PostingType] = None
    title: Optional[str] = None
    category_id: Optional[int] = None
    dre_subcategory: Optional[str] = None
    competence_date: Optional[date] = None
    due_date: Optional[date] = None
    payment_date: Optional[date] = None
    amount: Optional[Decimal] = None
    fines: Optional[Decimal] = None
    interest: Optional[Decimal] = None
    status: Optional[PostingStatus] = None
    barcode: Optional[str] = None
    beneficiary: Optional[str] = None
    payment_method: Optional[str] = None
    payment_pix_key: Optional[str] = None
    payment_bank: Optional[str] = None
    payment_agency: Optional[str] = None
    payment_account: Optional[str] = None
    observation: Optional[str] = None
    attachments: Optional[List[Attachment]] = None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, v: Optional[Decimal]) -> Optional[Decimal]:
        if v is not None and v < 0:
            raise ValueError("amount must be >= 0")
        return v

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and (len(v) < 1 or len(v) > 200):
            raise ValueError("title must be between 1 and 200 characters")
        return v

    @field_validator("beneficiary")
    @classmethod
    def validate_beneficiary(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and len(v) < 1:
            raise ValueError("beneficiary must be at least 1 character")
        return v


class PostingRead(PostingBase):
    id: int
    category_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class DRESubcategoryRead(BaseModel):
    id: int
    code: str
    label: str
    block: str
    sort_order: int
    is_active: bool


class DRESubcategoryCreate(BaseModel):
    code: str
    label: str
    block: str
    sort_order: int = 0
    is_active: bool = True


class DRESubcategoryUpdate(BaseModel):
    label: Optional[str] = None
    block: Optional[str] = None
    sort_order: Optional[int] = None
    is_active: Optional[bool] = None


class BoletoData(BaseModel):
    type: str  # "bancario" | "concessionaria"
    barcode: str
    barcode_formatted: str
    barcode_44: Optional[str] = None
    bank_code: Optional[str] = None
    bank_name: Optional[str] = None
    due_date: Optional[date] = None
    amount: Decimal = Decimal("0.0")
    beneficiary: Optional[str] = None
    cnpj: Optional[str] = None
    payer_name: Optional[str] = None
    payer_cnpj: Optional[str] = None
    is_valid: bool = True


class BoletoParseResponse(BaseModel):
    success: bool
    message: Optional[str] = None
    attachment: Optional[Attachment] = None
    boleto: Optional[BoletoData] = None


class PostingCommentCreate(BaseModel):
    content: str

    @field_validator("content")
    @classmethod
    def validate_content(cls, v: str) -> str:
        trimmed = v.strip()
        if not trimmed:
            raise ValueError("O comentário não pode ser vazio")
        return trimmed


class PostingCommentRead(BaseModel):
    id: int
    company_id: int
    posting_id: int
    user_id: str
    user_name: str
    user_avatar: Optional[str] = None
    content: str
    created_at: datetime
    updated_at: datetime


class PostingAuditItem(BaseModel):
    id: int
    occurred_at: datetime
    action: str
    actor_id: Optional[str] = None
    actor_name: Optional[str] = None
    changes: Optional[Dict[str, Any]] = None
    outcome: Optional[str] = "success"
    reason: Optional[str] = None


PatrimonioScopeType = Literal["propria", "animoshop", "consolidado"]


class PatrimonioStateRead(BaseModel):
    initialized: bool
    scope: PatrimonioScopeType = "propria"
    metric_overrides: Dict[str, Optional[float]] = {}
    animoshop_portfolio: Optional[Dict[str, float]] = None
    bank_accounts: Optional[List[Dict[str, Any]]] = None
    history: List[Dict[str, Any]] = []
    updated_at: Optional[datetime] = None
    updated_by_name: Optional[str] = None


class PatrimonioStateUpdate(BaseModel):
    scope: Optional[PatrimonioScopeType] = None
    metric_overrides: Optional[Dict[str, Optional[float]]] = None
    animoshop_portfolio: Optional[Dict[str, float]] = None
    bank_accounts: Optional[List[Dict[str, Any]]] = None
    history: Optional[List[Dict[str, Any]]] = None



