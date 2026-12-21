"""Models for Home Cockpit and User Dashboard Preferences.

Stores per-user, per-company dashboard configuration (widget visibility,
ordering, and layout sizes) for the modular Pareto Home cockpit.
"""

from __future__ import annotations

from datetime import datetime
import json
from typing import Any, ClassVar, Dict, Optional

from sqlalchemy import Column, Text
from sqlmodel import Field, SQLModel, UniqueConstraint

from app.core.time import utcnow


class UserDashboardPreference(SQLModel, table=True):
    """User-specific dashboard layout preferences per company/tenant and dashboard key."""

    __tablename__: ClassVar[str] = "user_dashboard_preferences"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "company_id",
            "dashboard_key",
            name="uq_user_company_dashboard",
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True, max_length=64, description="Better-Auth / Clerk user ID")
    company_id: int = Field(foreign_key="companies.id", index=True, description="ID da empresa/tenant ativo")
    dashboard_key: str = Field(
        default="home",
        max_length=64,
        index=True,
        description="Identificador do cockpit/dashboard (ex: 'home')",
    )
    layout: str = Field(
        default="{}",
        sa_column=Column(Text, nullable=False),
        description="JSON serializado contendo lista de widgets, ordem, visibilidade e tamanho",
    )
    version: int = Field(default=1, description="Versão do layout schema")
    created_at: datetime = Field(default_factory=utcnow, nullable=False)
    updated_at: datetime = Field(default_factory=utcnow, nullable=False)

    def get_layout(self) -> Dict[str, Any]:
        """Parse layout JSON string into a dict, falling back to empty dict."""
        try:
            return json.loads(self.layout) if self.layout else {}
        except (ValueError, TypeError):
            return {}
