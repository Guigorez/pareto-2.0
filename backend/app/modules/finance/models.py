from datetime import date, datetime
from enum import Enum
from typing import Optional

from decimal import Decimal
from sqlalchemy import Column, Integer, Numeric, ForeignKey
from sqlmodel import Field, SQLModel, Text, UniqueConstraint

from app.core.time import utcnow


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
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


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

    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)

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
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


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
    created_at: datetime = Field(default_factory=utcnow)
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
    created_at: datetime = Field(default_factory=utcnow)


class DREPeriodClosing(SQLModel, table=True):
    """Monthly DRE period closing and approval status.

    Tracks whether a given month's financial statement has been prepared,
    submitted for supervisory review, approved by finance supervisor/management,
    or formally presented.
    """

    __tablename__ = "dre_period_closings"
    __table_args__ = (
        UniqueConstraint("company_id", "year", "month", name="uq_dre_period_closing_company_year_month"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    year: int = Field(index=True)
    month: int = Field(index=True)

    # Lifecycle status: draft | in_review | changes_requested | approved | presented
    status: str = Field(default="draft", index=True, max_length=32)

    # Submission info (Camila/Caio)
    submitted_by: Optional[str] = Field(default=None, max_length=64, index=True)
    submitted_by_name: Optional[str] = Field(default=None, max_length=120)
    submitted_at: Optional[datetime] = Field(default=None, index=True)

    # Review info (André / Carlos / Fernando)
    reviewed_by: Optional[str] = Field(default=None, max_length=64, index=True)
    reviewed_by_name: Optional[str] = Field(default=None, max_length=120)
    reviewed_at: Optional[datetime] = Field(default=None, index=True)
    review_decision: Optional[str] = Field(default=None, max_length=32)
    review_notes: Optional[str] = Field(default=None, sa_type=Text)

    # Presentation info
    presented_by: Optional[str] = Field(default=None, max_length=64, index=True)
    presented_by_name: Optional[str] = Field(default=None, max_length=120)
    presented_at: Optional[datetime] = Field(default=None, index=True)

    # Financial snapshots at time of submission/approval
    net_revenue_snapshot: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(14, 2)))
    net_profit_snapshot: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(14, 2)))
    margin_snapshot: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(6, 2)))

    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class FinancialPostingComment(SQLModel, table=True):
    __tablename__ = "financial_posting_comments"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    posting_id: int = Field(
        sa_column=Column("posting_id", Integer, ForeignKey("financial_postings.id", ondelete="CASCADE"), index=True, nullable=False)
    )
    user_id: str = Field(index=True)
    user_name: str
    user_avatar: Optional[str] = Field(default=None)
    content: str = Field(sa_type=Text)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class FinancialPatrimonioState(SQLModel, table=True):
    """Shared per-company consolidated equity position, bank accounts, and reconciliation history."""

    __tablename__ = "financial_patrimonio_states"
    __table_args__ = (
        UniqueConstraint("company_id", name="uq_financial_patrimonio_company"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    scope: str = Field(default="propria", max_length=32)
    metric_overrides_json: str = Field(default="{}", sa_type=Text)
    animoshop_portfolio_json: Optional[str] = Field(default=None, sa_type=Text)
    bank_accounts_json: Optional[str] = Field(default=None, sa_type=Text)
    history_json: str = Field(default="[]", sa_type=Text)
    updated_by_id: Optional[str] = Field(default=None, max_length=64)
    updated_by_name: Optional[str] = Field(default=None, max_length=120)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


