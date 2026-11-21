"""Regression tests for the team picker used by work management."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.modules.auth.models import Team
from app.modules.auth.router_teams import list_my_teams


def _result(values: list[object]) -> MagicMock:
    result = MagicMock()
    result.scalars.return_value.all.return_value = values
    return result


def _rows_result(rows: list[tuple[object, ...]]) -> MagicMock:
    result = MagicMock()
    result.all.return_value = rows
    return result


@pytest.mark.asyncio
async def test_member_team_picker_is_limited_by_membership_and_company() -> None:
    team = Team(id=7, name="Marketing", description="Campanhas")
    db = AsyncMock()
    db.execute.side_effect = [_result([team]), _rows_result([(7, 2)])]
    request = SimpleNamespace(state=SimpleNamespace(company={"id": 42}))

    response = await list_my_teams(
        request=request,
        db=db,
        current_user={"id": "user-1", "role": "user", "is_superuser": False},
    )

    first_statement = str(db.execute.await_args_list[0].args[0])
    assert "team_companies" in first_statement
    assert "team_members" in first_statement
    assert response == [{
        "id": 7,
        "name": "Marketing",
        "description": "Campanhas",
        "member_count": 2,
    }]


@pytest.mark.asyncio
async def test_admin_team_picker_lists_company_teams_without_membership_filter() -> None:
    team = Team(id=3, name="Financeiro")
    db = AsyncMock()
    db.execute.side_effect = [_result([team]), _rows_result([])]
    request = SimpleNamespace(state=SimpleNamespace(company={"id": 9}))

    response = await list_my_teams(
        request=request,
        db=db,
        current_user={"id": "admin-1", "role": "admin", "is_superuser": False},
    )

    first_statement = str(db.execute.await_args_list[0].args[0])
    assert "team_companies" in first_statement
    assert "team_members" not in first_statement
    assert response[0]["name"] == "Financeiro"
