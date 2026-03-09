from typing import AsyncGenerator

import httpx
import pytest
import pytest_asyncio
from fastapi import Request
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlmodel import SQLModel
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.database import Base
from app.core.dependencies import get_tenant_db
from app.main import app

# Create an in-memory SQLite database for testing
test_engine = create_async_engine(
    "sqlite+aiosqlite://",
    connect_args={"check_same_thread": False}
)

# Custom dependency to override get_tenant_db
async def override_get_tenant_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSession(test_engine, expire_on_commit=False) as session:
        yield session

app.dependency_overrides[get_tenant_db] = override_get_tenant_db

# Middleware to mock request.state.company and bypass auth
class MockAuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Allow tests to set company_id via header
        company_id_str = request.headers.get("X-Test-Company-Id")
        if company_id_str:
            company_id = int(company_id_str)
        else:
            company_id = 1

        request.state.company = {"id": company_id, "schema_name": "public"}
        request.state.user = {"id": 1, "email": "test@example.com"}

        return await call_next(request)

# Remove the actual BetterAuthMiddleware and insert our mock one
# We do this to prevent the actual DB queries in BetterAuthMiddleware from failing
from app.core.auth_middleware import BetterAuthMiddleware

app.user_middleware = [m for m in app.user_middleware if m.cls is not BetterAuthMiddleware]
app.add_middleware(MockAuthMiddleware)

@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    # Create tables before each test and drop them after
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(SQLModel.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.drop_all)
        await conn.run_sync(Base.metadata.drop_all)

@pytest_asyncio.fixture
async def async_client() -> AsyncGenerator[AsyncClient, None]:
    async with AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        yield client

@pytest.mark.asyncio
async def test_crud_postings(async_client: AsyncClient):
    headers = {"X-Test-Company-Id": "1"}

    # Create
    posting_data = {
        "title": "Software License",
        "category": "Software",
        "due_date": "2024-05-15",
        "amount": 299.99,
        "beneficiary": "Vendor Inc",
        "type": "payable"
    }

    res = await async_client.post("/api/v1/finance/postings", json=posting_data, headers=headers)
    assert res.status_code == 200, res.text
    created = res.json()
    assert created["id"] is not None
    assert created["title"] == "Software License"
    assert created["status"] == "pending"

    posting_id = created["id"]

    # List
    res = await async_client.get("/api/v1/finance/postings", headers=headers)
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 1
    assert items[0]["id"] == posting_id

    # Read by ID
    res = await async_client.get(f"/api/v1/finance/postings/{posting_id}", headers=headers)
    assert res.status_code == 200
    assert res.json()["title"] == "Software License"

    # Update
    update_data = {"amount": 350.00}
    res = await async_client.put(f"/api/v1/finance/postings/{posting_id}", json=update_data, headers=headers)
    assert res.status_code == 200
    assert res.json()["amount"] == "350.00"

    # Delete
    res = await async_client.delete(f"/api/v1/finance/postings/{posting_id}", headers=headers)
    assert res.status_code == 200

    # Verify deletion
    res = await async_client.get(f"/api/v1/finance/postings/{posting_id}", headers=headers)
    assert res.status_code == 404

@pytest.mark.asyncio
async def test_crud_categories(async_client: AsyncClient):
    headers = {"X-Test-Company-Id": "1"}

    # Create
    category_data = {
        "name": "Office Supplies",
        "color": "#FF5733",
        "description": "Pens, paper, etc."
    }

    res = await async_client.post("/api/v1/finance/categories", json=category_data, headers=headers)
    assert res.status_code == 200, res.text
    created = res.json()
    assert created["id"] is not None
    assert created["name"] == "Office Supplies"

    category_id = created["id"]

    # List
    res = await async_client.get("/api/v1/finance/categories", headers=headers)
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 1
    assert items[0]["id"] == category_id

    # Read by ID
    res = await async_client.get(f"/api/v1/finance/categories/{category_id}", headers=headers)
    assert res.status_code == 200
    assert res.json()["name"] == "Office Supplies"

    # Update
    update_data = {"name": "General Office Supplies"}
    res = await async_client.put(f"/api/v1/finance/categories/{category_id}", json=update_data, headers=headers)
    assert res.status_code == 200
    assert res.json()["name"] == "General Office Supplies"

    # Delete
    res = await async_client.delete(f"/api/v1/finance/categories/{category_id}", headers=headers)
    assert res.status_code == 200

    # Verify deletion
    res = await async_client.get(f"/api/v1/finance/categories/{category_id}", headers=headers)
    assert res.status_code == 404

@pytest.mark.asyncio
async def test_multi_tenant_isolation(async_client: AsyncClient):
    headers_c1 = {"X-Test-Company-Id": "1"}
    headers_c2 = {"X-Test-Company-Id": "2"}

    # Create posting in company 1
    posting_data = {
        "title": "Company 1 Expense",
        "category": "Misc",
        "due_date": "2024-05-15",
        "amount": 100.0,
        "beneficiary": "Vendor A",
        "type": "payable"
    }
    res = await async_client.post("/api/v1/finance/postings", json=posting_data, headers=headers_c1)
    assert res.status_code == 200

    # List in company 2 (should be empty)
    res = await async_client.get("/api/v1/finance/postings", headers=headers_c2)
    assert res.status_code == 200
    assert len(res.json()) == 0

    # List in company 1 (should have 1 item)
    res = await async_client.get("/api/v1/finance/postings", headers=headers_c1)
    assert res.status_code == 200
    assert len(res.json()) == 1

@pytest.mark.asyncio
async def test_recurrences(async_client: AsyncClient):
    headers = {"X-Test-Company-Id": "1"}

    posting_data = {
        "title": "Monthly Subscription",
        "category": "SaaS",
        "due_date": "2024-01-01",
        "amount": 50.0,
        "beneficiary": "Cloud Provider",
        "type": "payable",
        "recurrence": {
            "count": 3,
            "period": "monthly"
        }
    }

    res = await async_client.post("/api/v1/finance/postings", json=posting_data, headers=headers)
    assert res.status_code == 200
    created = res.json()
    assert created["title"] == "Monthly Subscription (1/3)"

    # List should show 3 items
    res = await async_client.get("/api/v1/finance/postings", headers=headers)
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 3
    titles = [item["title"] for item in items]
    assert "Monthly Subscription (1/3)" in titles
    assert "Monthly Subscription (2/3)" in titles
    assert "Monthly Subscription (3/3)" in titles

@pytest.mark.asyncio
async def test_auto_pay_status_update(async_client: AsyncClient):
    headers = {"X-Test-Company-Id": "1"}

    # Create
    posting_data = {
        "title": "Utility Bill",
        "category": "Utilities",
        "due_date": "2024-05-15",
        "amount": 120.50,
        "beneficiary": "Power Co",
        "type": "payable"
    }
    res = await async_client.post("/api/v1/finance/postings", json=posting_data, headers=headers)
    assert res.status_code == 200
    posting_id = res.json()["id"]
    assert res.json()["status"] == "pending"

    # Update payment_date
    update_data = {"payment_date": "2024-05-14"}
    res = await async_client.put(f"/api/v1/finance/postings/{posting_id}", json=update_data, headers=headers)
    assert res.status_code == 200
    updated = res.json()

    # Verify status changed to "paid"
    assert updated["payment_date"] == "2024-05-14"
    assert updated["status"] == "paid"

@pytest.mark.asyncio
async def test_validations_negative_amount_empty_title(async_client: AsyncClient):
    headers = {"X-Test-Company-Id": "1"}

    posting_data = {
        "title": "",  # Empty title
        "category": "Misc",
        "due_date": "2024-05-15",
        "amount": -100.0,  # Negative amount
        "beneficiary": "Someone",
        "type": "payable"
    }

    res = await async_client.post("/api/v1/finance/postings", json=posting_data, headers=headers)
    assert res.status_code == 422

    errors = res.json()["detail"]
    # Check that both amount and title validations failed
    error_locs = [err["loc"] for err in errors]
    assert any("amount" in loc for loc in error_locs)
    assert any("title" in loc for loc in error_locs)
