"""Models for Home Cockpit and User Dashboard Preferences.

Stores per-user, per-company dashboard configuration (widget visibility,
ordering, and layout sizes) for the modular Pareto Home cockpit.
"""

from __future__ import annotations

from datetime import datetime
import json
from typing import Any, ClassVar, Dict, List, Optional

from sqlalchemy import Column, Text
from sqlmodel import Field, SQLModel, UniqueConstraint

from app.core.time import utcnow


# Canonical widget identifier catalogue for the Home cockpit
CANONICAL_WIDGET_IDS = (
    "my_day",
    "sales_mtd",
    "finance_dre",
    "purchase_rupture",
    "operations",
    "executive",
)

# Standard default layout for general users
DEFAULT_HOME_LAYOUT: Dict[str, Any] = {
    "version": 1,
    "preset": "default",
    "widgets": [
        {"id": "my_day", "visible": True, "order": 0, "size": "full"},
        {"id": "sales_mtd", "visible": True, "order": 1, "size": "half"},
        {"id": "finance_dre", "visible": True, "order": 2, "size": "half"},
        {"id": "purchase_rupture", "visible": True, "order": 3, "size": "half"},
        {"id": "operations", "visible": True, "order": 4, "size": "half"},
        {"id": "executive", "visible": False, "order": 5, "size": "full"},
    ],
}

# Role-specific presets tailored to operational domains
ROLE_PRESETS: Dict[str, Dict[str, Any]] = {
    "default": DEFAULT_HOME_LAYOUT,
    "admin": {
        "version": 1,
        "preset": "admin",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "sales_mtd", "visible": True, "order": 1, "size": "half"},
            {"id": "finance_dre", "visible": True, "order": 2, "size": "half"},
            {"id": "purchase_rupture", "visible": True, "order": 3, "size": "half"},
            {"id": "operations", "visible": True, "order": 4, "size": "half"},
            {"id": "executive", "visible": True, "order": 5, "size": "full"},
        ],
    },
    "finance": {
        "version": 1,
        "preset": "finance",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "finance_dre", "visible": True, "order": 1, "size": "full"},
            {"id": "sales_mtd", "visible": True, "order": 2, "size": "half"},
            {"id": "purchase_rupture", "visible": False, "order": 3, "size": "half"},
            {"id": "operations", "visible": False, "order": 4, "size": "half"},
            {"id": "executive", "visible": False, "order": 5, "size": "full"},
        ],
    },
    "financeiro": {
        "version": 1,
        "preset": "finance",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "finance_dre", "visible": True, "order": 1, "size": "full"},
            {"id": "sales_mtd", "visible": True, "order": 2, "size": "half"},
            {"id": "purchase_rupture", "visible": False, "order": 3, "size": "half"},
            {"id": "operations", "visible": False, "order": 4, "size": "half"},
            {"id": "executive", "visible": False, "order": 5, "size": "full"},
        ],
    },
    "sales": {
        "version": 1,
        "preset": "sales",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "sales_mtd", "visible": True, "order": 1, "size": "full"},
            {"id": "purchase_rupture", "visible": True, "order": 2, "size": "half"},
            {"id": "finance_dre", "visible": True, "order": 3, "size": "half"},
            {"id": "operations", "visible": False, "order": 4, "size": "half"},
            {"id": "executive", "visible": False, "order": 5, "size": "full"},
        ],
    },
    "vendas": {
        "version": 1,
        "preset": "sales",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "sales_mtd", "visible": True, "order": 1, "size": "full"},
            {"id": "purchase_rupture", "visible": True, "order": 2, "size": "half"},
            {"id": "finance_dre", "visible": True, "order": 3, "size": "half"},
            {"id": "operations", "visible": False, "order": 4, "size": "half"},
            {"id": "executive", "visible": False, "order": 5, "size": "full"},
        ],
    },
    "purchases": {
        "version": 1,
        "preset": "purchases",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "purchase_rupture", "visible": True, "order": 1, "size": "full"},
            {"id": "operations", "visible": True, "order": 2, "size": "half"},
            {"id": "sales_mtd", "visible": True, "order": 3, "size": "half"},
            {"id": "finance_dre", "visible": False, "order": 4, "size": "half"},
            {"id": "executive", "visible": False, "order": 5, "size": "full"},
        ],
    },
    "compras": {
        "version": 1,
        "preset": "purchases",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "purchase_rupture", "visible": True, "order": 1, "size": "full"},
            {"id": "operations", "visible": True, "order": 2, "size": "half"},
            {"id": "sales_mtd", "visible": True, "order": 3, "size": "half"},
            {"id": "finance_dre", "visible": False, "order": 4, "size": "half"},
            {"id": "executive", "visible": False, "order": 5, "size": "full"},
        ],
    },
    "importacao": {
        "version": 1,
        "preset": "purchases",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "purchase_rupture", "visible": True, "order": 1, "size": "full"},
            {"id": "operations", "visible": True, "order": 2, "size": "half"},
            {"id": "sales_mtd", "visible": True, "order": 3, "size": "half"},
            {"id": "finance_dre", "visible": False, "order": 4, "size": "half"},
            {"id": "executive", "visible": False, "order": 5, "size": "full"},
        ],
    },
    "operations": {
        "version": 1,
        "preset": "operations",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "operations", "visible": True, "order": 1, "size": "full"},
            {"id": "purchase_rupture", "visible": True, "order": 2, "size": "half"},
            {"id": "sales_mtd", "visible": False, "order": 3, "size": "half"},
            {"id": "finance_dre", "visible": False, "order": 4, "size": "half"},
            {"id": "executive", "visible": False, "order": 5, "size": "full"},
        ],
    },
    "operacoes": {
        "version": 1,
        "preset": "operations",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "operations", "visible": True, "order": 1, "size": "full"},
            {"id": "purchase_rupture", "visible": True, "order": 2, "size": "half"},
            {"id": "sales_mtd", "visible": False, "order": 3, "size": "half"},
            {"id": "finance_dre", "visible": False, "order": 4, "size": "half"},
            {"id": "executive", "visible": False, "order": 5, "size": "full"},
        ],
    },
    "diretoria": {
        "version": 1,
        "preset": "executive",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "executive", "visible": True, "order": 1, "size": "full"},
            {"id": "sales_mtd", "visible": True, "order": 2, "size": "half"},
            {"id": "finance_dre", "visible": True, "order": 3, "size": "half"},
            {"id": "purchase_rupture", "visible": True, "order": 4, "size": "half"},
            {"id": "operations", "visible": False, "order": 5, "size": "half"},
        ],
    },
    "executive": {
        "version": 1,
        "preset": "executive",
        "widgets": [
            {"id": "my_day", "visible": True, "order": 0, "size": "full"},
            {"id": "executive", "visible": True, "order": 1, "size": "full"},
            {"id": "sales_mtd", "visible": True, "order": 2, "size": "half"},
            {"id": "finance_dre", "visible": True, "order": 3, "size": "half"},
            {"id": "purchase_rupture", "visible": True, "order": 4, "size": "half"},
            {"id": "operations", "visible": False, "order": 5, "size": "half"},
        ],
    },
}


def get_default_layout_for_role(role: Optional[str] = None) -> Dict[str, Any]:
    """Return default widget layout matching user role or fallback to system default."""
    if not role:
        return DEFAULT_HOME_LAYOUT.copy()
    normalized = role.strip().lower()
    if normalized in ROLE_PRESETS:
        return ROLE_PRESETS[normalized].copy()
    return DEFAULT_HOME_LAYOUT.copy()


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

    def set_layout(self, data: Dict[str, Any]) -> None:
        """Serialize dict into layout JSON string."""
        self.layout = json.dumps(data)
