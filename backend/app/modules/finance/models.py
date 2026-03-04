from datetime import date, datetime, timezone
from enum import Enum
from typing import Optional

from decimal import Decimal
from sqlalchemy import Column, Numeric
from sqlmodel import Field, SQLModel, Text, UniqueConstraint


class PostingType(str, Enum):
    PAYABLE = "payable"
    RECEIVABLE = "receivable"

class PostingStatus(str, Enum):
    PENDING = "pending"
    PAID = "paid"
    OVERDUE = "overdue"

class FinancialCategory(SQLModel, table=True):
    __tablename__ = "financial_categories"
    __table_args__ = (
        UniqueConstraint("company_id", "name", name="uq_category_company_name"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    name: str = Field(index=True)
    color: str = Field(default="#64748b") # Default slate-500
    description: Optional[str] = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class FinancialPosting(SQLModel, table=True):
    __tablename__ = "financial_postings"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    type: str = Field(index=True)
    title: str = Field(index=True)
    category: str = Field(index=True)
    due_date: date = Field(index=True)
    payment_date: Optional[date] = Field(default=None)
    amount: Decimal = Field(default=Decimal("0.0"), sa_column=Column(Numeric(12, 2)))
    fines: Decimal = Field(default=Decimal("0.0"), sa_column=Column(Numeric(12, 2)))
    interest: Decimal = Field(default=Decimal("0.0"), sa_column=Column(Numeric(12, 2)))
    status: str = Field(default="pending", index=True)
    
    # Payment details
    barcode: Optional[str] = Field(default=None)
    beneficiary: str
    
    # Additional info
    observation: Optional[str] = Field(default=None, sa_type=Text)
    # Stored as JSON string: [{"name": "file.pdf", "url": "..."}]
    attachments: str = Field(default="[]", sa_type=Text)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    # Recurrence
    recurrence_id: Optional[str] = Field(default=None, index=True) # UUID string
    recurrence_period: Optional[str] = Field(default=None) # 'monthly', etc.
