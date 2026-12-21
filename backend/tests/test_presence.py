"""Tests for user presence tracking."""

from __future__ import annotations

from datetime import timedelta

import pytest
from starlette.requests import Request

from app.core.presence import PresenceManager
from app.core.time import utcnow
from app.modules.presence.router import (
    PresenceHeartbeatRequest,
    PresenceLeaveRequest,
    get_active_users,
    heartbeat,
    leave_presence,
)


@pytest.mark.asyncio
async def test_presence_manager_heartbeat_and_active():
    pm = PresenceManager(ttl_seconds=2)
    user_info = {
        "id": "usr-1",
        "name": "Guilherme",
        "nickname": "Gui",
        "email": "gui@animoshop.com.br",
        "avatar_base64": "data:image/png;base64,abc",
    }

    # 1. First heartbeat
    active = await pm.heartbeat(
        company_id=1,
        company_slug="animoshop",
        user_id="usr-1",
        session_id="tab-1",
        user_info=user_info,
        status="online",
    )
    assert len(active) == 1
    assert active[0]["id"] == "usr-1"
    assert active[0]["name"] == "Guilherme"
    assert active[0]["nickname"] == "Gui"
    assert active[0]["status"] == "online"
    assert active[0]["avatar_base64"] == "data:image/png;base64,abc"
    assert active[0]["company_slug"] == "animoshop"

    # 2. Same user opens second tab -> aggregated as one user with 2 sessions
    active = await pm.heartbeat(
        company_id=1,
        company_slug="animoshop",
        user_id="usr-1",
        session_id="tab-2",
        user_info=user_info,
        status="online",
    )
    assert len(active) == 1

    # 3. Add second user from a different company/brand in the same workspace
    user2_info = {
        "id": "usr-2",
        "name": "Caio Nunes",
        "nickname": None,
        "email": "caio@animoshop.com.br",
        "avatar_base64": None,
    }
    active = await pm.heartbeat(
        company_id=2,
        company_slug="novoon",
        user_id="usr-2",
        session_id="tab-caio",
        user_info=user2_info,
        status="away",
    )
    # Presence is scoped to the requesting company: company 1's user is not leaked.
    assert len(active) == 1
    assert active[0]["id"] == "usr-2"
    assert active[0]["status"] == "away"
    assert active[0]["company_slug"] == "novoon"

    # Explicit company queries stay scoped, while an unscoped query still sees both
    # sorted by status (online first).
    company1_active = await pm.get_active_users(company_id=1)
    assert [u["id"] for u in company1_active] == ["usr-1"]
    company2_active = await pm.get_active_users(company_id=2)
    assert [u["id"] for u in company2_active] == ["usr-2"]

    active = await pm.get_active_users()
    assert len(active) == 2
    assert active[0]["id"] == "usr-1"
    assert active[0]["status"] == "online"
    assert active[1]["id"] == "usr-2"
    assert active[1]["status"] == "away"
    assert active[1]["company_slug"] == "novoon"


@pytest.mark.asyncio
async def test_presence_manager_session_leave():
    pm = PresenceManager(ttl_seconds=10)
    user1 = {"id": "u1", "name": "User 1", "email": "u1@test.com"}

    # Register 2 sessions
    await pm.heartbeat(
        company_id=1,
        company_slug="animoshop",
        user_id="u1",
        session_id="tab-1",
        user_info=user1,
    )
    await pm.heartbeat(
        company_id=1,
        company_slug="animoshop",
        user_id="u1",
        session_id="tab-2",
        user_info=user1,
    )

    # Leave tab 1 -> user still active because tab 2 is open
    await pm.leave(user_id="u1", session_id="tab-1")
    active = await pm.get_active_users()
    assert len(active) == 1

    # Leave tab 2 -> user now gone
    await pm.leave(user_id="u1", session_id="tab-2")
    active = await pm.get_active_users()
    assert len(active) == 0


@pytest.mark.asyncio
async def test_presence_manager_ttl_expiry():
    pm = PresenceManager(ttl_seconds=1)
    user1 = {"id": "u1", "name": "User 1", "email": "u1@test.com"}

    await pm.heartbeat(
        company_id=1,
        company_slug="animoshop",
        user_id="u1",
        session_id="tab-1",
        user_info=user1,
    )
    assert len(await pm.get_active_users()) == 1

    # Manually backdate the session past TTL
    now = utcnow()
    pm._users["u1"].sessions["tab-1"].last_seen = now - timedelta(seconds=5)

    # Calling get_active_users prunes it
    active = await pm.get_active_users()
    assert len(active) == 0


@pytest.mark.asyncio
async def test_presence_router_endpoints():
    request = Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/api/v1/presence/heartbeat",
            "headers": [(b"x-company-slug", b"novoon")],
            "server": ("testserver", 80),
        }
    )
    request.state.company = {"id": 2, "name": "Novoon", "slug": "novoon"}
    current_user = {
        "id": "u-test",
        "name": "Tester",
        "nickname": "Testy",
        "email": "test@test.com",
        "image": "avatar-data",
    }

    # 1. Heartbeat
    payload = PresenceHeartbeatRequest(session_id="sess-abc", status="online")
    res = await heartbeat(payload, request, user=current_user)
    assert res.count >= 1
    matched = [u for u in res.users if u.id == "u-test"]
    assert len(matched) == 1
    assert matched[0].name == "Tester"
    assert matched[0].nickname == "Testy"
    assert matched[0].avatar_base64 == "avatar-data"
    assert matched[0].company_slug == "novoon"

    # 2. Get active
    res_active = await get_active_users(request, user=current_user)
    assert any(u.id == "u-test" for u in res_active.users)

    # 3. Leave
    leave_payload = PresenceLeaveRequest(session_id="sess-abc")
    res_leave = await leave_presence(leave_payload, request, user=current_user)
    assert res_leave == {"ok": True}

    res_after_leave = await get_active_users(request, user=current_user)
    assert not any(u.id == "u-test" for u in res_after_leave.users)
