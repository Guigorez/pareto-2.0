"""Regression tests for audit events emitted by configuration mutations."""

from __future__ import annotations

import json
from types import SimpleNamespace

from sqlmodel import select

from app.modules.audit.models import AuditEvent
from app.modules.config.models import AppConfig
from app.modules.config.router import set_config
from tests.audit_test_helpers import _sync_session


ACTOR = {"id": "actor-1", "name": "Auditor de teste", "is_superuser": True}


def test_config_update_records_change_without_storing_value() -> None:
    engine, session = _sync_session(AppConfig.__table__)
    try:
        request = SimpleNamespace(
            state=SimpleNamespace(
                company={"id": 1},
                user=ACTOR,
                request_id="request-config-1",
                deployment_sha="sha-config-1",
            )
        )
        set_config(
            request,
            AppConfig(
                key="commission_percent",
                value="12.75",
                description="Comissão usada nos cálculos",
            ),
            session,
        )

        event = session.exec(
            select(AuditEvent).where(AuditEvent.action == "configuration.updated")
        ).one()
        assert event.company_id == 1
        assert event.actor_id == "actor-1"
        assert event.request_id == "request-config-1"
        assert event.deployment_sha == "sha-config-1"
        assert "12.75" not in (event.changes_json or "")
        assert "Comissão usada" not in (event.changes_json or "")
        assert "value" in (event.changes_json or "")

        set_config(
            request,
            AppConfig(
                key="commission_percent",
                value="13.25",
                description="Nova descrição",
            ),
            session,
        )
        events = session.exec(
            select(AuditEvent)
            .where(AuditEvent.action == "configuration.updated")
            .order_by(AuditEvent.id)
        ).all()
        updated = json.loads(events[-1].changes_json or "{}")
        assert updated["changed_fields"] == ["value", "description"]
        assert updated["description_present_before"] is True
        assert updated["description_present_after"] is True
        assert "13.25" not in (events[-1].changes_json or "")
        assert "Nova descrição" not in (events[-1].changes_json or "")
    finally:
        session.close()
        engine.dispose()
