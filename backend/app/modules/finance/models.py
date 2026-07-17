from datetime import date, datetime, timezone
from enum import Enum
from typing import Optional

from decimal import Decimal
from sqlalchemy import Column, Integer, Numeric, ForeignKey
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
    created_at: datetime = Field(default_factory=lambda: datetime.utcnow())
    updated_at: datetime = Field(default_factory=lambda: datetime.utcnow())



class FinancialPosting(SQLModel, table=True):
    __tablename__ = "financial_postings"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    type: str = Field(index=True)
    title: str = Field(index=True)
    # FK para FinancialCategory (nullable para compatibilidade durante migração)
    category_id: Optional[int] = Field(
        default=None,
        sa_column=Column("category_id", Integer, ForeignKey("financial_categories.id", ondelete="SET NULL"), index=True, nullable=True)
    )
    # Competencia contabil (mes de reconhecimento no DRE), pode diferir do vencimento
    competence_date: Optional[date] = Field(default=None, index=True)
    due_date: date = Field(index=True)
    payment_date: Optional[date] = Field(default=None)
    amount: Decimal = Field(default=Decimal("0.0"), sa_column=Column(Numeric(12, 2)))
    fines: Decimal = Field(default=Decimal("0.0"), sa_column=Column(Numeric(12, 2)))
    interest: Decimal = Field(default=Decimal("0.0"), sa_column=Column(Numeric(12, 2)))
    status: str = Field(default="pending", index=True)
    
    # Payment details
    barcode: Optional[str] = Field(default=None)
    beneficiary: str
    payment_method: Optional[str] = Field(default=None)
    payment_pix_key: Optional[str] = Field(default=None)
    payment_bank: Optional[str] = Field(default=None)
    payment_agency: Optional[str] = Field(default=None)
    payment_account: Optional[str] = Field(default=None)
    
    # Additional info
    observation: Optional[str] = Field(default=None, sa_type=Text)
    # Stored as JSON string: [{"name": "file.pdf", "url": "..."}]
    attachments: str = Field(default="[]", sa_type=Text)

    created_at: datetime = Field(default_factory=lambda: datetime.utcnow())
    updated_at: datetime = Field(default_factory=lambda: datetime.utcnow())

    # Recurrence
    recurrence_id: Optional[str] = Field(default=None, index=True) # UUID string
    recurrence_period: Optional[str] = Field(default=None) # 'monthly', etc.

    # DRE classification — set at posting creation time to feed the Income Statement
    # Valid values: salarios, pagamento_terceiros, tecnologia_sistemas, lisa_fixo,
    #   outras_despesas_admin, juros_pronampe, outras_despesas_financeiras
    # None = unclassified (won't appear in any DRE fixed/financial block)
    dre_subcategory: Optional[str] = Field(default=None, index=True)


class DRESubcategoryDefinition(SQLModel, table=True):
    __tablename__ = "dre_subcategory_definitions"
    __table_args__ = (
        UniqueConstraint("company_id", "code", name="uq_dre_subcategory_company_code"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    code: str = Field(index=True)
    label: str
    block: str = Field(index=True)  # cogs | fixed | financial | revenue_special
    sort_order: int = Field(default=0, index=True)
    is_active: bool = Field(default=True, index=True)
    created_at: datetime = Field(default_factory=lambda: datetime.utcnow())
    updated_at: datetime = Field(default_factory=lambda: datetime.utcnow())


class LisaLogUpload(SQLModel, table=True):
    __tablename__ = "lisalog_uploads"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    original_filename: str
    reference_start: Optional[date] = Field(default=None, index=True)
    reference_end: Optional[date] = Field(default=None, index=True)
    total_services: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 4)))
    fixed_suggested_total: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 4)))
    variable_suggested_total: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 4)))
    status: str = Field(default="parsed", index=True)  # parsed | applied
    created_at: datetime = Field(default_factory=lambda: datetime.utcnow())
    applied_at: Optional[datetime] = Field(default=None)


class LisaLogUploadLine(SQLModel, table=True):
    __tablename__ = "lisalog_upload_lines"

    id: Optional[int] = Field(default=None, primary_key=True)
    upload_id: int = Field(index=True, foreign_key="lisalog_uploads.id")
    company_id: int = Field(index=True)
    service_name: str = Field(sa_type=Text)
    unit_price: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 4)))
    quantity: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 4)))
    line_total: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 4)))
    suggested_class: str = Field(default="ignore", index=True)  # fixed | variable | ignore
    final_class: str = Field(default="ignore", index=True)      # fixed | variable | ignore
    created_at: datetime = Field(default_factory=lambda: datetime.utcnow())
