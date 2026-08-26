"""
Guilhermina Persistence Models
==============================
Stores generated reports for Guilhermina and specialist agents to avoid redundant LLM calls.
"""

from datetime import datetime
from typing import Optional, Dict, Any
import json
from sqlmodel import Field, SQLModel


class GuilherminaReport(SQLModel, table=True):
    __tablename__ = "guilhermina_reports"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    agent_type: str = Field(default="luneta", index=True)  # "luneta", "ads", etc.
    period: str = Field(index=True)  # "YYYY-MM", ex: "2026-08"
    
    # Serialized JSON reports
    macro_json: str = Field(default="{}")
    micro_json: str = Field(default="{}")
    
    generated_by: str = Field(default="cron_8am")  # "cron_8am" | "manual_user"
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)

    def get_macro(self) -> Dict[str, Any]:
        try:
            return json.loads(self.macro_json)
        except Exception:
            return {}

    def get_micro(self) -> Dict[str, Any]:
        try:
            return json.loads(self.micro_json)
        except Exception:
            return {}
