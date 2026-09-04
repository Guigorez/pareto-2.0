"""
DRE (Demonstrativo de Resultado do Exercício) schemas.

Structures returned by the /finance/dre endpoint.
"""
from datetime import datetime
from decimal import Decimal
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class DRELineItem(BaseModel):
    """A single line inside a DRE block."""
    key: str                      # machine-readable key, e.g. "impostos"
    label: str                    # display label in pt-BR
    value: float                  # absolute monetary value (always positive)
    display_mode: str = "currency"  # "currency" | "percent"
    is_deduction: bool = False    # True → renders as (-) negative line
    is_result: bool = False       # True → renders as a sub-total/result line
    is_subitem: bool = False      # True → rendered indented under parent
    pct_gross: Optional[float] = None   # % of gross revenue (vertical analysis)


class DREBlock(BaseModel):
    """One of the 5 main DRE blocks."""
    id: str            # "revenue" | "cogs" | "variable" | "fixed" | "financial"
    label: str         # e.g. "1. BLOCO DE RECEITA"
    items: List[DRELineItem]
    result_value: float          # the block's bottom-line result
    result_label: str            # e.g. "= RECEITA LÍQUIDA"
    result_key: str              # e.g. "receita_liquida"
    pct_gross: Optional[float] = None   # result as % of gross revenue


class DREResponse(BaseModel):
    """Single-month DRE response."""
    year: int
    month: int
    period_label: str            # e.g. "Dezembro 2025"
    gross_revenue: float
    net_revenue: float
    gross_profit: float
    contribution_margin: float
    ebitda: float
    net_income: float
    taxes_mode: str              # "estimated" | "actual" — which tax value is active
    blocks: List[DREBlock]


# ---------------------------------------------------------------------------
# Multi-month comparative view
# ---------------------------------------------------------------------------

class DREMonthColumn(BaseModel):
    """One month's values for a single DRE line, used in the comparative view."""
    year: int
    month: int
    period_label: str
    value: float
    pct_gross: Optional[float] = None


class DRELineComparative(BaseModel):
    """A DRE line with values for multiple months."""
    key: str
    label: str
    display_mode: str = "currency"
    is_deduction: bool = False
    is_result: bool = False
    is_subitem: bool = False
    months: List[DREMonthColumn]


class DREBlockComparative(BaseModel):
    """A DRE block in comparative view."""
    id: str
    label: str
    result_label: str
    result_key: str
    items: List[DRELineComparative]
    result_months: List[DREMonthColumn]


class DREComparativeResponse(BaseModel):
    """Multi-month comparative DRE response."""
    year: int
    month_start: int
    month_end: int
    period_labels: List[str]
    blocks: List[DREBlockComparative]


# ---------------------------------------------------------------------------
# DRE Period Closing & Approval Lifecycle schemas
# ---------------------------------------------------------------------------

DREClosingStatus = Literal["draft", "in_review", "changes_requested", "approved", "presented"]


class DREPeriodClosingResponse(BaseModel):
    """Monthly DRE closing and supervisory review status."""
    id: Optional[int] = None
    company_id: int
    year: int
    month: int
    status: DREClosingStatus = "draft"
    submitted_by: Optional[str] = None
    submitted_by_name: Optional[str] = None
    submitted_at: Optional[datetime] = None
    reviewed_by: Optional[str] = None
    reviewed_by_name: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    review_decision: Optional[str] = None
    review_notes: Optional[str] = None
    presented_by: Optional[str] = None
    presented_by_name: Optional[str] = None
    presented_at: Optional[datetime] = None
    net_revenue_snapshot: Optional[Decimal] = None
    net_profit_snapshot: Optional[Decimal] = None
    margin_snapshot: Optional[Decimal] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class DRESubmitReviewRequest(BaseModel):
    notes: Optional[str] = Field(default=None, max_length=1000)


class DREReviewDecisionRequest(BaseModel):
    decision: Literal["approve", "changes_requested", "reopen"]
    notes: Optional[str] = Field(default=None, max_length=2000)


class DREPresentRequest(BaseModel):
    notes: Optional[str] = Field(default=None, max_length=1000)


class DREYearSummaryItem(BaseModel):
    year: int
    month: int
    month_name: str
    status: DREClosingStatus
    net_revenue: Optional[float] = None
    net_income: Optional[float] = None
    profit_margin: Optional[float] = None
    closing: Optional[DREPeriodClosingResponse] = None

