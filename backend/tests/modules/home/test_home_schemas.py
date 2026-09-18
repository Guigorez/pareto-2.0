"""Unit tests for Home Cockpit Pydantic Schemas.

Path: backend/tests/modules/home/test_home_schemas.py
"""

from datetime import datetime, timezone
import pytest
from pydantic import ValidationError

from app.modules.home.schemas import (
    HomeHubResponse,
    PreferenceUpdateResponse,
    UserDashboardPreferenceResponse,
    UserDashboardPreferenceUpdate,
    WidgetConfigItem,
    get_default_widgets_for_role,
    resolve_role_preset_name,
)


def test_widget_config_item_valid():
    w = WidgetConfigItem(id="my_day", visible=True, order=0, size="full")
    assert w.id == "my_day"
    assert w.visible is True
    assert w.order == 0
    assert w.size == "full"


def test_widget_config_item_defaults():
    w = WidgetConfigItem(id="sales_mtd", order=1)
    assert w.visible is True
    assert w.size == "half"
    assert w.settings is None


def test_widget_config_item_rejects_negative_order():
    with pytest.raises(ValidationError) as exc:
        WidgetConfigItem(id="sales_mtd", order=-1)
    assert "order" in str(exc.value)


def test_widget_config_item_rejects_empty_id():
    with pytest.raises(ValidationError) as exc:
        WidgetConfigItem(id="", order=0)
    assert "id" in str(exc.value)


def test_preference_update_rejects_duplicate_widget_ids():
    items = [
        WidgetConfigItem(id="my_day", order=0),
        WidgetConfigItem(id="my_day", order=1),
    ]
    with pytest.raises(ValidationError) as exc:
        UserDashboardPreferenceUpdate(widgets=items)
    assert "Duplicate widget id" in str(exc.value)


def test_preference_update_rejects_empty_widgets_list():
    with pytest.raises(ValidationError):
        UserDashboardPreferenceUpdate(widgets=[])


def test_preference_response_serialization():
    items = [
        WidgetConfigItem(id="my_day", visible=True, order=0, size="full"),
        WidgetConfigItem(id="sales_mtd", visible=True, order=1, size="half"),
    ]
    now = datetime.now(timezone.utc)
    resp = UserDashboardPreferenceResponse(
        version=1,
        widgets=items,
        preset="custom",
        updated_at=now,
    )
    dumped = resp.model_dump()
    assert dumped["version"] == 1
    assert len(dumped["widgets"]) == 2
    assert dumped["preset"] == "custom"
    assert dumped["updated_at"] == now


def test_role_preset_generator():
    admin_widgets = get_default_widgets_for_role("admin")
    assert len(admin_widgets) == 6
    exec_widget = next(w for w in admin_widgets if w.id == "executive")
    assert exec_widget.visible is True

    finance_widgets = get_default_widgets_for_role("finance")
    dre_widget = next(w for w in finance_widgets if w.id == "finance_dre")
    assert dre_widget.size == "full"
    assert dre_widget.order == 1

    unknown_role_widgets = get_default_widgets_for_role("contractor")
    default_widgets = get_default_widgets_for_role("default")
    assert [w.id for w in unknown_role_widgets] == [w.id for w in default_widgets]


def test_resolve_role_preset_name():
    assert resolve_role_preset_name("admin") == "admin"
    assert resolve_role_preset_name("gerente") == "executive"
    assert resolve_role_preset_name("financeiro") == "finance"
    assert resolve_role_preset_name("vendas") == "sales"
    assert resolve_role_preset_name("compras") == "purchases"
    assert resolve_role_preset_name("operacoes") == "operations"
    assert resolve_role_preset_name("unknown_role") == "default"
    assert resolve_role_preset_name(None) == "default"
    assert resolve_role_preset_name(None, is_superuser=True) == "admin"


def test_home_hub_schema_validation():
    payload = {
        "my_day": {
            "pending_tasks": 3,
            "next_task": {
                "title": "Conferir container",
                "due_date": "2026-09-18",
                "priority": "high",
            },
            "unread_notifications": 2,
            "recent_mentions": [
                {
                    "id": 1,
                    "operation_id": 4,
                    "author": "Matheus",
                    "content": "Aprovado",
                    "created_at": "2026-09-17T12:00:00",
                }
            ],
        },
        "team": {
            "active_imports": 4,
            "team_tasks_pending": 12,
            "sales_today": 45,
            "role_context": "admin",
        },
    }
    validated = HomeHubResponse(**payload)
    assert validated.my_day.pending_tasks == 3
    assert validated.my_day.next_task is not None
    assert validated.my_day.next_task.title == "Conferir container"
    assert validated.team.sales_today == 45


def test_preference_update_boundary_50_widgets_accepted():
    items = [WidgetConfigItem(id=f"w_{i}", order=i) for i in range(50)]
    update = UserDashboardPreferenceUpdate(widgets=items)
    assert len(update.widgets) == 50


def test_preference_update_rejects_exceeding_50_widgets():
    items = [WidgetConfigItem(id=f"w_{i}", order=i) for i in range(51)]
    with pytest.raises(ValidationError) as exc:
        UserDashboardPreferenceUpdate(widgets=items)
    assert "at most 50 items" in str(exc.value)

