from __future__ import annotations

from typing import Any

import pytest

from app.core.realtime import (
    RealtimeHub,
    create_realtime_ticket,
    decode_realtime_ticket,
)
from app.core.time import utcnow
from app.modules.purchase.models import OperationNote
from app.modules.purchase.router_operation import _operation_note_response
from app.modules.purchase.schemas import OperationNoteCreate


class FakeWebSocket:
    def __init__(self, *, fail: bool = False) -> None:
        self.fail = fail
        self.events: list[dict[str, Any]] = []

    async def send_json(self, event: dict[str, Any]) -> None:
        if self.fail:
            raise RuntimeError("closed")
        self.events.append(event)


def test_realtime_ticket_keeps_channel_scope() -> None:
    token = create_realtime_ticket(
        channel="purchase_operation_chat",
        company_id=7,
        resource_id=42,
        user_id="user-123",
    )

    claims = decode_realtime_ticket(token)

    assert claims["type"] == "realtime_ticket"
    assert claims["channel"] == "purchase_operation_chat"
    assert claims["company_id"] == 7
    assert claims["resource_id"] == 42
    assert claims["sub"] == "user-123"


@pytest.mark.asyncio
async def test_realtime_hub_broadcasts_and_prunes_closed_sockets() -> None:
    hub = RealtimeHub(send_timeout_seconds=0.1)
    connected = FakeWebSocket()
    closed = FakeWebSocket(fail=True)

    assert await hub.subscribe("chat:1", connected) == 1  # type: ignore[arg-type]
    assert await hub.subscribe("chat:1", closed) == 2  # type: ignore[arg-type]

    event = {"type": "message.created", "message_id": 9}
    await hub.broadcast("chat:1", event)

    assert connected.events == [event]
    assert await hub.connection_count("chat:1") == 1
    assert await hub.unsubscribe("chat:1", connected) == 0  # type: ignore[arg-type]


def test_operation_note_contract_normalizes_and_validates_input() -> None:
    note = OperationNoteCreate(
        content="  Container liberado  ",
        category="logistica",
        mentions='["user-1"]',
    )

    assert note.content == "Container liberado"
    assert note.category == "logistica"
    assert note.mentions == '["user-1"]'

    with pytest.raises(ValueError):
        OperationNoteCreate(content="   ")

    with pytest.raises(ValueError):
        OperationNoteCreate(content="ok", mentions="not-json")


def test_legacy_prefixed_note_is_exposed_as_structured_category() -> None:
    legacy_note = OperationNote(
        id=5,
        operation_id=12,
        author_id="user-1",
        author_name="Clara",
        content="[LOGÍSTICA] Container liberado",
        mentions="[]",
        created_at=utcnow(),
    )

    response = _operation_note_response(legacy_note)

    assert response.category == "logistica"
    assert response.content == "Container liberado"
