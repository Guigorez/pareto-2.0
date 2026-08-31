from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from app.core.capability_guard import require_capability
from app.modules.finance.access import require_finance_capability
from app.modules.organization.authorization import CapabilityGrant, EffectiveAccess


def _request() -> SimpleNamespace:
    return SimpleNamespace(state=SimpleNamespace(company={"id": 1}))


@pytest.mark.asyncio
async def test_finance_capability_allows_explicit_company_grant(monkeypatch):
    access = EffectiveAccess(
        "user-1",
        1,
        [CapabilityGrant("finance.marketplace_manage", scope="company")],
    )
    monkeypatch.setattr(
        "app.core.capability_guard.resolve_task_actor",
        AsyncMock(return_value={"role": "user", "organization_access": access}),
    )

    await require_finance_capability(_request(), object(), "finance.marketplace_manage")


@pytest.mark.asyncio
async def test_finance_capability_rejects_missing_grant(monkeypatch):
    monkeypatch.setattr(
        "app.core.capability_guard.resolve_task_actor",
        AsyncMock(
            return_value={
                "role": "user",
                "organization_access": EffectiveAccess("user-1", 1),
            }
        ),
    )

    with pytest.raises(HTTPException) as error:
        await require_finance_capability(_request(), object(), "finance.marketplace_confirm")

    assert error.value.status_code == 403


@pytest.mark.asyncio
async def test_finance_capability_accepts_grant_from_one_active_team(monkeypatch):
    access = EffectiveAccess(
        "user-1",
        1,
        [
            CapabilityGrant(
                "finance.lisalog_manage",
                scope="team",
                team_id="operations",
            )
        ],
        team_ids=["operations"],
    )
    monkeypatch.setattr(
        "app.core.capability_guard.resolve_task_actor",
        AsyncMock(return_value={"role": "user", "organization_access": access}),
    )

    await require_finance_capability(_request(), object(), "finance.lisalog_manage")


@pytest.mark.asyncio
async def test_finance_capability_keeps_legacy_admin_bypass(monkeypatch):
    monkeypatch.setattr(
        "app.core.capability_guard.resolve_task_actor",
        AsyncMock(return_value={"role": "administrator", "organization_access": None}),
    )

    await require_finance_capability(_request(), object(), "finance.lisalog_export")
