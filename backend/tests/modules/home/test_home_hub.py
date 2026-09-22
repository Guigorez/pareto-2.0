"""Regression and Backward Compatibility tests for GET /api/v1/home/hub.

Path: backend/tests/modules/home/test_home_hub.py
"""

from datetime import date, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
import pytest

from app.modules.home.router import get_home_hub
from app.modules.home.schemas import HomeHubResponse


@pytest.mark.asyncio
async def test_get_home_hub_preserves_contract():
    req = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": "user-1", "role": "admin"},
            company={"id": 10},
        )
    )
    mock_db = MagicMock()
    mock_db.execute = AsyncMock()

    mock_scalar = MagicMock()
    mock_scalar.scalar.return_value = 5
    mock_scalar.scalars.return_value.first.return_value = None
    mock_scalar.scalars.return_value.all.return_value = []
    mock_db.execute.return_value = mock_scalar

    response = await get_home_hub(req, mock_db)

    # Validate against strict Pydantic HomeHubResponse contract
    validated = HomeHubResponse(**response)
    assert validated.my_day.pending_tasks == 5
    assert validated.my_day.unread_notifications == 5
    assert validated.team.active_imports == 5
    assert validated.team.sales_today == 5
    assert validated.team.role_context == "admin"


@pytest.mark.asyncio
async def test_get_home_hub_resilient_to_missing_user_state():
    req = SimpleNamespace(
        state=SimpleNamespace(
            user=None,
            company={"id": 10},
        )
    )
    mock_db = MagicMock()
    mock_db.execute = AsyncMock()

    mock_scalar = MagicMock()
    mock_scalar.scalar.return_value = 0
    mock_scalar.scalars.return_value.first.return_value = None
    mock_scalar.scalars.return_value.all.return_value = []
    mock_db.execute.return_value = mock_scalar

    response = await get_home_hub(req, mock_db)
    assert response["team"]["role_context"] == "user"
    assert response["my_day"]["pending_tasks"] == 0


@pytest.mark.asyncio
async def test_get_home_hub_with_next_task_and_mentions():
    mock_task = SimpleNamespace(
        title="Revisar pedido #123",
        due_date=date(2026, 9, 20),
        priority="urgent",
    )
    mock_mention = SimpleNamespace(
        id=10,
        operation_id=42,
        author_name="Carlos",
        content="Favor verificar @user-1",
        created_at=datetime(2026, 9, 17, 10, 30, 0),
    )

    req = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": "user-1", "role": "finance"},
            company={"id": 10},
        )
    )

    # Sequence of responses for the DB calls in get_home_hub:
    # 1. pending_tasks (scalar)
    # 2. next_task (scalars.first)
    # 3. unread_notifications (scalar)
    # 4. mentions (scalars.all)
    # 5. team_tasks (scalar)
    # 6. active_imports (scalar)
    # 7. sales_today (scalar)
    res_tasks = MagicMock()
    res_tasks.scalar.return_value = 3

    res_next_task = MagicMock()
    res_next_task.scalars.return_value.first.return_value = mock_task

    res_notif = MagicMock()
    res_notif.scalar.return_value = 2

    res_mentions = MagicMock()
    res_mentions.scalars.return_value.all.return_value = [mock_mention]

    res_team_tasks = MagicMock()
    res_team_tasks.scalar.return_value = 7

    res_imports = MagicMock()
    res_imports.scalar.return_value = 1

    res_sales = MagicMock()
    res_sales.scalar.return_value = 15

    mock_db = MagicMock()
    mock_db.execute = AsyncMock(
        side_effect=[
            res_tasks,
            res_next_task,
            res_notif,
            res_mentions,
            res_team_tasks,
            res_imports,
            res_sales,
        ]
    )

    response = await get_home_hub(req, mock_db)
    validated = HomeHubResponse(**response)

    assert validated.my_day.pending_tasks == 3
    assert validated.my_day.next_task is not None
    assert validated.my_day.next_task.title == "Revisar pedido #123"
    assert validated.my_day.next_task.due_date == "2026-09-20"
    assert validated.my_day.next_task.priority == "urgent"
    assert validated.my_day.unread_notifications == 2
    assert len(validated.my_day.recent_mentions) == 1
    assert validated.my_day.recent_mentions[0].author == "Carlos"
    assert validated.team.team_tasks_pending == 7
    assert validated.team.active_imports == 1
    assert validated.team.sales_today == 15
    assert validated.team.role_context == "finance"
