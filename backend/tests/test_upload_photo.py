import io
import pytest
from pathlib import Path
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.modules.purchase.router import router


@pytest.fixture
def photo_app():
    """Exercise the real upload route with an authenticated tenant fixture."""
    fixture_app = FastAPI()
    fixture_app.include_router(router, prefix="/api/v1/purchase")
    upload_root = Path(__file__).resolve().parents[1] / "uploads"
    fixture_app.mount("/uploads", StaticFiles(directory=upload_root), name="uploads")

    @fixture_app.middleware("http")
    async def tenant_context(request, call_next):
        request.state.company = {"id": 1}
        request.state.user = {"id": "upload-test-user"}
        return await call_next(request)

    return fixture_app

@pytest.mark.asyncio
async def test_upload_product_photo_endpoint(photo_app):
    async with AsyncClient(transport=ASGITransport(app=photo_app), base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4")
        files = {"file": ("test_product.png", fake_image, "image/png")}
        headers = {"X-Company-ID": "comp-1"}
        
        response = await ac.post("/api/v1/purchase/upload-photo", files=files, headers=headers)
        assert response.status_code == 200, response.text
        data = response.json()
        assert data["status"] == "success"
        assert data["url"].startswith("/uploads/products/")
        
        # Test that the uploaded file can be served statically
        get_res = await ac.get(data["url"])
        assert get_res.status_code == 200
        assert len(get_res.content) > 0
        uploaded = Path(__file__).resolve().parents[1] / data["url"].lstrip("/")
        assert uploaded.parent == Path(__file__).resolve().parents[1] / "uploads" / "products"
        uploaded.unlink()

@pytest.mark.asyncio
async def test_upload_product_photo_invalid_extension(photo_app):
    async with AsyncClient(transport=ASGITransport(app=photo_app), base_url="http://test") as ac:
        fake_file = io.BytesIO(b"echo evil")
        files = {"file": ("script.sh", fake_file, "text/plain")}
        headers = {"X-Company-ID": "comp-1"}
        
        response = await ac.post("/api/v1/purchase/upload-photo", files=files, headers=headers)
        assert response.status_code == 400
        assert "inválida" in response.text


@pytest.mark.asyncio
async def test_upload_product_photo_requires_authentication(monkeypatch):
    # Local development injects its own fixture identity for missing tokens.
    from app.core.config import settings

    monkeypatch.setattr(settings, "ENV", "production")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        response = await ac.post("/api/v1/purchase/upload-photo", files={"file": ("test.png", b"image", "image/png")})
        assert response.status_code == 401
