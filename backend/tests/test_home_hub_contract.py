"""Contract verification test for legacy /api/v1/home/hub endpoint.
Authoritative source: PROJECT.md § Feature 1 & Acceptance Criteria.
"""

from __future__ import annotations

from types import SimpleNamespace
import pytest

from app.modules.home.router import get_home_hub
from app.modules.notifications.models import Notification
from app.modules.purchase.models import ImportOperation, OperationNote
from app.modules.sales.models import Sale
from app.modules.tasks.models import Task
from tests.audit_test_helpers import _session


@pytest.mark.asyncio
async def test_home_hub_retrocompatibility_contract() -> None:
    """Verifies that get_home_hub preserves all keys and structure expected by legacy clients."""
    engine, session = await _session(
        Task.__table__,
        Notification.__table__,
        OperationNote.__table__,
        ImportOperation.__table__,
        Sale.__table__,
    )
    try:
        request = SimpleNamespace(
            state=SimpleNamespace(
                company={"id": 1},
                user={"id": "user-test-e2e", "role": "admin"},
            )
        )
        response = await get_home_hub(request=request, db=session)

        # Top-level keys
        assert "my_day" in response, "Response must contain 'my_day' key"
        assert "team" in response, "Response must contain 'team' key"

        # My Day structure
        my_day = response["my_day"]
        assert "pending_tasks" in my_day
        assert isinstance(my_day["pending_tasks"], int)
        assert "next_task" in my_day
        assert "unread_notifications" in my_day
        assert isinstance(my_day["unread_notifications"], int)
        assert "recent_mentions" in my_day
        assert isinstance(my_day["recent_mentions"], list)

        # Team structure
        team = response["team"]
        assert "active_imports" in team
        assert isinstance(team["active_imports"], int)
        assert "team_tasks_pending" in team
        assert isinstance(team["team_tasks_pending"], int)
        assert "sales_today" in team
        assert isinstance(team["sales_today"], int)
        assert "role_context" in team
        assert team["role_context"] == "admin"
    finally:
        await session.close()
        await engine.dispose()
