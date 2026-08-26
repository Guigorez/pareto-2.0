"""
Nala Persistence Models
=======================
Stores cached reports for Nala AI to minimize LLM token costs and ensure instant UI response.
"""

from datetime import datetime
from typing import Optional, Dict, Any
import json
from sqlmodel import Field, SQLModel


class NalaReport(SQLModel, table=True):
    __tablename__ = "nala_reports"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    report_type: str = Field(index=True)  # "operation_audit", "procurement_suggestions"
    reference_id: str = Field(index=True)  # operation_id (e.g. "12") or period (e.g. "2026-08")
    
    report_json: str = Field(default="{}")
    
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)

    def get_data(self) -> Dict[str, Any]:
        try:
            return json.loads(self.report_json)
        except Exception:
            return {}
