from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, field_validator

# Re-export enums from models to avoid circular imports if strictly separated, 
# but here reusing the enum definition or redefining it is common. 
# Better to import or redefine? 
# Usually best to import if models.py is dependency free, but models depends on sqlmodel.
# I'll redefine them or use strings in Pydantic to keep schemas clean, or import if clean.
# Let's import from models for consistency.
from .models import PostingStatus, PostingType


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
    category: str
    due_date: date
    payment_date: Optional[date] = None
    amount: Decimal
    fines: Decimal = Decimal("0.0")
    interest: Decimal = Decimal("0.0")
    status: PostingStatus = PostingStatus.PENDING
    barcode: Optional[str] = None
    beneficiary: str
    observation: Optional[str] = None
    attachments: List[Attachment] = []

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, v: Decimal) -> Decimal:
        if v <= 0:
            raise ValueError("amount must be > 0")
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
    category: Optional[str] = None
    due_date: Optional[date] = None
    payment_date: Optional[date] = None
    amount: Optional[Decimal] = None
    fines: Optional[Decimal] = None
    interest: Optional[Decimal] = None
    status: Optional[PostingStatus] = None
    barcode: Optional[str] = None
    beneficiary: Optional[str] = None
    observation: Optional[str] = None
    attachments: Optional[List[Attachment]] = None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, v: Optional[Decimal]) -> Optional[Decimal]:
        if v is not None and v <= 0:
            raise ValueError("amount must be > 0")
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
    created_at: datetime
    updated_at: datetime
