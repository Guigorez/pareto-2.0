import io
import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app

@pytest.mark.asyncio
async def test_upload_product_photo_endpoint():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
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

@pytest.mark.asyncio
async def test_upload_product_photo_invalid_extension():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        fake_file = io.BytesIO(b"echo evil")
        files = {"file": ("script.sh", fake_file, "text/plain")}
        headers = {"X-Company-ID": "comp-1"}
        
        response = await ac.post("/api/v1/purchase/upload-photo", files=files, headers=headers)
        assert response.status_code == 400
        assert "inválida" in response.text
