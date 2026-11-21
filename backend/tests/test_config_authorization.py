"""Regression tests for the configuration write boundary."""

from types import SimpleNamespace

import pytest

from app.modules.config import router


@pytest.mark.asyncio
async def test_superuser_can_write_configuration_without_organization_grant() -> None:
    request = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": "guilherme", "is_superuser": True},
            company={"id": 1},
        )
    )

    assert await router._require_config_manage(request, object()) == request.state.user


@pytest.mark.asyncio
async def test_regular_configuration_writer_uses_modern_capability_guard(monkeypatch) -> None:
    request = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": "operator", "is_superuser": False},
            company={"id": 1},
        )
    )
    calls = {}

    async def fake_guard(request_arg, session_arg, capability, **kwargs):
        calls.update(
            request=request_arg,
            session=session_arg,
            capability=capability,
            kwargs=kwargs,
        )
        return {"id": "operator"}

    monkeypatch.setattr(router, "require_capability", fake_guard)
    session = object()

    assert await router._require_config_manage(request, session) == {"id": "operator"}
    assert calls == {
        "request": request,
        "session": session,
        "capability": "config.manage",
        "kwargs": {"allow_any_active_team": True},
    }
