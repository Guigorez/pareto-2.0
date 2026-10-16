"""Small in-process realtime primitives.

The current deployment runs a single API process, so an in-memory fan-out is
enough for the operation chat. The channel API is intentionally generic so a
Redis-backed implementation can replace it when the API is horizontally
scaled, without changing websocket payloads or feature code.
"""

from __future__ import annotations

import asyncio
from collections import defaultdict
from datetime import timedelta
from typing import Any

from fastapi import WebSocket
import jwt
from jwt.exceptions import PyJWTError

from app.core.config import settings
from app.core.time import utcnow


REALTIME_TICKET_ALGORITHM = "HS256"
REALTIME_TICKET_TTL_SECONDS = 60


def create_realtime_ticket(
    *,
    channel: str,
    company_id: int,
    resource_id: int,
    user_id: str,
) -> str:
    now = utcnow()
    payload = {
        "type": "realtime_ticket",
        "channel": channel,
        "company_id": company_id,
        "resource_id": resource_id,
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(seconds=REALTIME_TICKET_TTL_SECONDS),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=REALTIME_TICKET_ALGORITHM)


def decode_realtime_ticket(token: str) -> dict[str, Any]:
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[REALTIME_TICKET_ALGORITHM],
        )
    except PyJWTError as exc:
        raise ValueError("Invalid or expired realtime ticket") from exc

    if payload.get("type") != "realtime_ticket":
        raise ValueError("Invalid realtime ticket type")
    return payload


class RealtimeHub:
    """Fan JSON events out to the sockets subscribed to one channel."""

    def __init__(self, *, send_timeout_seconds: float = 3.0) -> None:
        self._channels: dict[str, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()
        self._send_timeout_seconds = send_timeout_seconds

    async def subscribe(self, channel: str, websocket: WebSocket) -> int:
        async with self._lock:
            self._channels[channel].add(websocket)
            return len(self._channels[channel])

    async def unsubscribe(self, channel: str, websocket: WebSocket) -> int:
        async with self._lock:
            sockets = self._channels.get(channel)
            if not sockets:
                return 0
            sockets.discard(websocket)
            if not sockets:
                self._channels.pop(channel, None)
                return 0
            return len(sockets)

    async def connection_count(self, channel: str) -> int:
        async with self._lock:
            return len(self._channels.get(channel, ()))

    async def broadcast(self, channel: str, event: dict[str, Any]) -> None:
        async with self._lock:
            sockets = tuple(self._channels.get(channel, ()))
        if not sockets:
            return

        async def send(websocket: WebSocket) -> WebSocket | None:
            try:
                await asyncio.wait_for(
                    websocket.send_json(event),
                    timeout=self._send_timeout_seconds,
                )
                return None
            except Exception:
                return websocket

        stale = [
            websocket
            for websocket in await asyncio.gather(*(send(socket) for socket in sockets))
            if websocket is not None
        ]
        if not stale:
            return

        for ws in stale:
            try:
                if hasattr(ws, "close"):
                    close_coro = ws.close(code=1011)
                    if asyncio.iscoroutine(close_coro):
                        asyncio.create_task(close_coro)
            except Exception:
                pass

        async with self._lock:
            current = self._channels.get(channel)
            if current is None:
                return
            current.difference_update(stale)
            if not current:
                self._channels.pop(channel, None)

