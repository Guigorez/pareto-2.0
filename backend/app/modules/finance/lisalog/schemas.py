from datetime import date, datetime
from decimal import Decimal
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


LisaClass = Literal["fixed", "variable", "ignore"]


class LisaLogLineOut(BaseModel):
    id: int
    service_name: str
    unit_price: Decimal
    quantity: Decimal
    line_total: Decimal
    suggested_class: LisaClass
    final_class: LisaClass


class LisaLogUploadResponse(BaseModel):
    upload_id: int
    original_filename: str
    reference_start: Optional[date] = None
    reference_end: Optional[date] = None
    total_services: Decimal
    fixed_suggested_total: Decimal
    variable_suggested_total: Decimal
    lines: List[LisaLogLineOut]
    created_at: datetime
    applied_at: Optional[datetime] = None


class LisaLogUploadListItem(BaseModel):
    upload_id: int
    original_filename: str
    reference_start: Optional[date] = None
    reference_end: Optional[date] = None
    total_services: Decimal
    fixed_suggested_total: Decimal
    variable_suggested_total: Decimal
    total_lines: int = 0
    created_at: datetime
    applied_at: Optional[datetime] = None
    status: str


class LisaLogLineClassification(BaseModel):
    line_id: int
    final_class: LisaClass


class LisaLogApplyRequest(BaseModel):
    due_date: date
    competence_date: Optional[date] = None
    reference_label: Optional[str] = None
    beneficiary: str = "LisaLog"
    line_classifications: List[LisaLogLineClassification] = Field(default_factory=list)


class LisaLogExportRequest(BaseModel):
    reference_label: Optional[str] = None
    line_classifications: List[LisaLogLineClassification] = Field(default_factory=list)


class LisaLogApplyResponse(BaseModel):
    upload_id: int
    fixed_total: Decimal
    variable_total: Decimal
    postings_created: List[int]
    message: str


class LisaLogUnitRatesResponse(BaseModel):
    picking_master: float
    picking_fracionado: float
    etiqueta: float
    impressao: float
    expedicao: float
