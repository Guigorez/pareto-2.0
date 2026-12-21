"""Preflight from the packaged WebView must reach the same routes as development."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
@pytest.mark.parametrize("origin", ["http://tauri.localhost", "https://tauri.localhost", "tauri://localhost",
                                    "https://tauri.localhost.invalid"])
async def test_desktop_preflight(origin):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.options(
            "/api/v1/sales/dashboard",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "Authorization,X-Company-Slug",
            },
        )

    if origin.endswith(".invalid"):
        assert response.status_code == 400
        assert "access-control-allow-origin" not in response.headers
    else:
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == origin
        assert response.headers["access-control-allow-credentials"] == "true"
