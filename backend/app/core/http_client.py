"""Shared HTTPX AsyncClient pool for outbound HTTP calls with keep-alive."""

from __future__ import annotations

import asyncio
from typing import Optional

import httpx

_client: Optional[httpx.AsyncClient] = None
_client_loop: Optional[asyncio.AbstractEventLoop] = None


def init_http_client() -> httpx.AsyncClient:
    """Initialize (or return existing) shared httpx.AsyncClient pool."""
    global _client, _client_loop
    try:
        running_loop: Optional[asyncio.AbstractEventLoop] = asyncio.get_running_loop()
    except RuntimeError:
        running_loop = None

    loop_changed = (
        running_loop is not None
        and _client_loop is not None
        and (_client_loop is not running_loop or _client_loop.is_closed())
    )
    if _client is None or _client.is_closed or loop_changed:
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(30.0, connect=5.0),
            limits=httpx.Limits(max_connections=100, max_keepalive_connections=20),
        )
        _client_loop = running_loop
    return _client


def get_http_client() -> httpx.AsyncClient:
    """Return the shared httpx.AsyncClient, lazily initializing if lifespan hasn't run."""
    return init_http_client()


async def close_http_client() -> None:
    """Close the shared httpx.AsyncClient on application shutdown."""
    global _client, _client_loop
    if _client is not None and not _client.is_closed:
        await _client.aclose()
    _client = None
    _client_loop = None
