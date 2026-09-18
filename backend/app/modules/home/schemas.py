"""Pydantic Schemas for Pareto Home Cockpit.

Path: backend/app/modules/home/schemas.py

Defines request/response contracts for:
1. Widget Layout Preferences (GET, PUT, POST /reset)
2. Home Hub Legacy Data (GET /hub) - Strict Backward Compatibility
3. Role-based Default Presets
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


# =============================================================================
# WIDGET CONFIGURATION & PREFERENCE SCHEMAS
# =============================================================================

# Valid standard widget IDs in the Cockpit Catalog
WidgetId = Literal[
    "my_day",
    "sales_mtd",
    "finance_dre",
    "purchase_rupture",
    "operations",
    "executive",
]

# Standard grid sizes
WidgetSize = Literal["full", "half", "third", "two_thirds"]


class WidgetConfigItem(BaseModel):
    """Configuration and positioning parameters for a single dashboard widget."""

    model_config = ConfigDict(extra="ignore")

    id: str = Field(
        ...,
        min_length=1,
        max_length=64,
        description="Unique widget identifier (e.g. 'my_day', 'sales_mtd')",
    )
    visible: bool = Field(
        default=True,
        description="Whether this widget is rendered on the dashboard grid",
    )
    order: int = Field(
        ...,
        ge=0,
        description="Display order index (0-indexed) within the grid container",
    )
    size: Optional[str] = Field(
        default="half",
        max_length=32,
        description="Grid width allocation: 'full', 'half', 'third', 'two_thirds'",
    )
    settings: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Optional widget-specific configurations or local filter states",
    )


class UserDashboardPreferenceResponse(BaseModel):
    """Response returned when querying user dashboard preferences."""

    model_config = ConfigDict(from_attributes=True)

    version: int = Field(
        default=1,
        ge=1,
        description="Preference schema version",
    )
    widgets: List[WidgetConfigItem] = Field(
        default_factory=list,
        description="List of configured widgets sorted by their display order",
    )
    preset: str = Field(
        default="default",
        max_length=64,
        description="Preset identifier applied (e.g. 'default', 'finance', 'custom')",
    )
    updated_at: Optional[datetime] = Field(
        default=None,
        description="UTC timestamp when the preference was last updated",
    )


class UserDashboardPreferenceUpdate(BaseModel):
    """Payload for updating user dashboard layout preferences."""

    model_config = ConfigDict(extra="ignore")

    widgets: List[WidgetConfigItem] = Field(
        ...,
        min_length=1,
        max_length=50,
        description="Non-empty list of widget configurations to persist (maximum 50 widgets)",
    )
    preset: Optional[str] = Field(
        default=None,
        max_length=64,
        description="Optional preset tag name (e.g. 'custom')",
    )
    version: Optional[int] = Field(
        default=1,
        ge=1,
        description="Client payload version",
    )

    @field_validator("widgets")
    @classmethod
    def validate_unique_widget_ids(cls, v: List[WidgetConfigItem]) -> List[WidgetConfigItem]:
        """Ensure no duplicate widget IDs exist in the submitted layout."""
        seen = set()
        for item in v:
            if item.id in seen:
                raise ValueError(f"Duplicate widget id '{item.id}' found in layout update")
            seen.add(item.id)
        return v


class PreferenceUpdateResponse(BaseModel):
    """Confirmation payload returned upon successful preference save."""

    status: str = Field(default="ok", description="Status code string")
    updated_at: datetime = Field(..., description="UTC timestamp of the persist operation")


# Alias for backward/forward naming compatibility
UserDashboardPreferenceUpdateResponse = PreferenceUpdateResponse


# =============================================================================
# BACKWARD COMPATIBILITY: HOME HUB SCHEMAS (GET /hub)
# =============================================================================

class NextTaskItem(BaseModel):
    """Next scheduled task for the user."""

    title: str
    due_date: Optional[str] = None
    priority: Optional[str] = None


class RecentMentionItem(BaseModel):
    """User mention in an operational note."""

    id: int
    operation_id: int
    author: str
    content: str
    created_at: str


class HomeMyDayData(BaseModel):
    """Individual productivity metrics."""

    pending_tasks: int = Field(ge=0)
    next_task: Optional[NextTaskItem] = None
    unread_notifications: int = Field(ge=0)
    recent_mentions: List[RecentMentionItem] = Field(default_factory=list)


class HomeTeamData(BaseModel):
    """Team-wide operational and sales indicators."""

    active_imports: int = Field(ge=0)
    team_tasks_pending: int = Field(ge=0)
    sales_today: int = Field(ge=0)
    role_context: str = Field(default="user")


class HomeHubResponse(BaseModel):
    """Contract for GET /api/v1/home/hub.

    Ensures strict backward compatibility with existing frontend clients.
    """

    my_day: HomeMyDayData
    team: HomeTeamData


# =============================================================================
# ROLE PRESETS & DEFAULT LAYOUT GENERATOR
# =============================================================================

DEFAULT_PRESET_CONFIGS: Dict[str, List[Dict[str, Any]]] = {
    "default": [
        {"id": "my_day", "visible": True, "order": 0, "size": "full"},
        {"id": "sales_mtd", "visible": True, "order": 1, "size": "half"},
        {"id": "finance_dre", "visible": True, "order": 2, "size": "half"},
        {"id": "purchase_rupture", "visible": True, "order": 3, "size": "half"},
        {"id": "operations", "visible": True, "order": 4, "size": "half"},
        {"id": "executive", "visible": False, "order": 5, "size": "full"},
    ],
    "admin": [
        {"id": "my_day", "visible": True, "order": 0, "size": "full"},
        {"id": "sales_mtd", "visible": True, "order": 1, "size": "half"},
        {"id": "finance_dre", "visible": True, "order": 2, "size": "half"},
        {"id": "purchase_rupture", "visible": True, "order": 3, "size": "half"},
        {"id": "operations", "visible": True, "order": 4, "size": "half"},
        {"id": "executive", "visible": True, "order": 5, "size": "full"},
    ],
    "executive": [
        {"id": "my_day", "visible": True, "order": 0, "size": "full"},
        {"id": "executive", "visible": True, "order": 1, "size": "full"},
        {"id": "sales_mtd", "visible": True, "order": 2, "size": "half"},
        {"id": "finance_dre", "visible": True, "order": 3, "size": "half"},
        {"id": "purchase_rupture", "visible": True, "order": 4, "size": "half"},
        {"id": "operations", "visible": True, "order": 5, "size": "half"},
    ],
    "finance": [
        {"id": "my_day", "visible": True, "order": 0, "size": "full"},
        {"id": "finance_dre", "visible": True, "order": 1, "size": "full"},
        {"id": "sales_mtd", "visible": True, "order": 2, "size": "half"},
        {"id": "purchase_rupture", "visible": False, "order": 3, "size": "half"},
        {"id": "operations", "visible": False, "order": 4, "size": "half"},
        {"id": "executive", "visible": False, "order": 5, "size": "full"},
    ],
    "purchases": [
        {"id": "my_day", "visible": True, "order": 0, "size": "full"},
        {"id": "purchase_rupture", "visible": True, "order": 1, "size": "full"},
        {"id": "operations", "visible": True, "order": 2, "size": "half"},
        {"id": "sales_mtd", "visible": True, "order": 3, "size": "half"},
        {"id": "finance_dre", "visible": False, "order": 4, "size": "half"},
        {"id": "executive", "visible": False, "order": 5, "size": "full"},
    ],
    "sales": [
        {"id": "my_day", "visible": True, "order": 0, "size": "full"},
        {"id": "sales_mtd", "visible": True, "order": 1, "size": "full"},
        {"id": "purchase_rupture", "visible": True, "order": 2, "size": "half"},
        {"id": "finance_dre", "visible": True, "order": 3, "size": "half"},
        {"id": "operations", "visible": False, "order": 4, "size": "half"},
        {"id": "executive", "visible": False, "order": 5, "size": "full"},
    ],
    "operations": [
        {"id": "my_day", "visible": True, "order": 0, "size": "full"},
        {"id": "operations", "visible": True, "order": 1, "size": "full"},
        {"id": "purchase_rupture", "visible": True, "order": 2, "size": "half"},
        {"id": "sales_mtd", "visible": True, "order": 3, "size": "half"},
        {"id": "finance_dre", "visible": False, "order": 4, "size": "half"},
        {"id": "executive", "visible": False, "order": 5, "size": "full"},
    ],
}


def resolve_role_preset_name(role: Optional[str] = None, is_superuser: bool = False) -> str:
    """Resolve normalized role preset name matching catalog keys."""
    if is_superuser:
        return "admin"
    if not role:
        return "default"
    normalized = role.strip().lower()
    role_alias = {
        "admin": "admin",
        "administrator": "admin",
        "administrador": "admin",
        "gerente": "executive",
        "gestor": "executive",
        "diretor": "executive",
        "diretoria": "executive",
        "executive": "executive",
        "financeiro": "finance",
        "financial": "finance",
        "finance": "finance",
        "contabilidade": "finance",
        "compras": "purchases",
        "purchases": "purchases",
        "purchase": "purchases",
        "buyer": "purchases",
        "comex": "purchases",
        "importacao": "purchases",
        "suprimentos": "purchases",
        "vendas": "sales",
        "sales": "sales",
        "comercial": "sales",
        "operacoes": "operations",
        "operations": "operations",
        "logistica": "operations",
        "rma": "operations",
        "expedicao": "operations",
    }
    return role_alias.get(normalized, "default")


def get_default_widgets_for_role(
    role: Optional[str] = None,
    is_superuser: bool = False,
) -> List[WidgetConfigItem]:
    """Return default widget configurations matching the specified user role.

    Falls back to 'default' preset if role is unspecified or not mapped.
    """
    preset_key = resolve_role_preset_name(role, is_superuser=is_superuser)
    raw_config = DEFAULT_PRESET_CONFIGS.get(preset_key, DEFAULT_PRESET_CONFIGS["default"])
    return [WidgetConfigItem(**item) for item in raw_config]
