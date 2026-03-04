import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlmodel import SQLModel

from app.core.dependencies import get_tenant_db
from app.modules.finance.router import router as finance_router

# Create an in-memory SQLite database engine and session for testing
engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
TestingSessionLocal = async_sessionmaker(
    bind=engine, class_=AsyncSession, expire_on_commit=False
)

async def override_get_tenant_db():
    async with TestingSessionLocal() as session:
        yield session

@pytest.fixture
def test_app():
    """Fixture that provides the FastAPI test application, setting up state via a middleware."""
    app = FastAPI()

    @app.middleware("http")
    async def mock_company_middleware(request: Request, call_next):
        company_id = int(request.headers.get("X-Test-Company-Id", "1"))
        request.state.company = {"id": company_id}
        response = await call_next(request)
        return response

    app.include_router(finance_router, prefix="/api/v1/finance")
    app.dependency_overrides[get_tenant_db] = override_get_tenant_db

    return app

@pytest.fixture(scope="session", autouse=True)
def setup_database():
    import asyncio

    async def init_db():
        async with engine.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)

    # Run init safely for Python 3.12+
    try:
        loop = asyncio.get_running_loop()
        loop.run_until_complete(init_db())
    except RuntimeError:
        asyncio.run(init_db())

    yield

    async def drop_db():
        async with engine.begin() as conn:
            await conn.run_sync(SQLModel.metadata.drop_all)

    # Run drop
    try:
        loop = asyncio.get_running_loop()
        loop.run_until_complete(drop_db())
    except RuntimeError:
        asyncio.run(drop_db())

@pytest.fixture
def client(test_app):
    with TestClient(test_app) as c:
        yield c

def test_create_posting(client: TestClient):
    payload = {
        "title": "Software License",
        "category": "Software",
        "due_date": "2024-12-01",
        "amount": 250.0,
        "beneficiary": "Vendor A",
        "type": "payable",
        "status": "pending"
    }

    # Defaults to company 1
    response = client.post("/api/v1/finance/postings", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["title"] == payload["title"]
    assert data["amount"] == payload["amount"]
    assert "id" in data

    # Save ID for later tests if we want, but these are isolated tests so we might need to rely on DB state.
    # Actually, the DB is shared across tests because engine is scoped to session.

def test_list_postings(client: TestClient):
    # Setup: Create a posting
    payload = {
        "title": "Rent",
        "category": "Facilities",
        "due_date": "2024-12-05",
        "amount": 1000.0,
        "beneficiary": "Landlord",
        "type": "payable"
    }
    client.post("/api/v1/finance/postings", json=payload)

    # Test list
    response = client.get("/api/v1/finance/postings")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    # Check if the created posting is in the list
    titles = [p["title"] for p in data]
    assert "Rent" in titles

def test_edit_posting(client: TestClient):
    # Setup: Create a posting
    payload = {
        "title": "Old Title",
        "category": "Misc",
        "due_date": "2024-12-10",
        "amount": 100.0,
        "beneficiary": "Supplier",
        "type": "payable"
    }
    create_response = client.post("/api/v1/finance/postings", json=payload)
    posting_id = create_response.json()["id"]

    # Test edit
    update_payload = {
        "title": "New Title",
        "amount": 150.0
    }
    response = client.put(f"/api/v1/finance/postings/{posting_id}", json=update_payload)
    assert response.status_code == 200
    data = response.json()
    assert data["title"] == "New Title"
    assert data["amount"] == 150.0

    # Verify in DB via GET
    get_response = client.get(f"/api/v1/finance/postings/{posting_id}")
    assert get_response.json()["title"] == "New Title"

def test_delete_posting(client: TestClient):
    # Setup: Create a posting
    payload = {
        "title": "To Delete",
        "category": "Misc",
        "due_date": "2024-12-15",
        "amount": 50.0,
        "beneficiary": "Supplier",
        "type": "payable"
    }
    create_response = client.post("/api/v1/finance/postings", json=payload)
    posting_id = create_response.json()["id"]

    # Test delete
    delete_response = client.delete(f"/api/v1/finance/postings/{posting_id}")
    assert delete_response.status_code == 200

    # Verify deletion
    get_response = client.get(f"/api/v1/finance/postings/{posting_id}")
    assert get_response.status_code == 404

def test_isolation_company_id(client: TestClient):
    # Test crítico: criar posting com company_id=1, listar com company_id=2 deve retornar vazio.

    # Create posting with company_id=1
    payload = {
        "title": "Company 1 Exclusive",
        "category": "Misc",
        "due_date": "2024-12-20",
        "amount": 500.0,
        "beneficiary": "Supplier",
        "type": "payable"
    }
    create_response = client.post(
        "/api/v1/finance/postings",
        json=payload,
        headers={"X-Test-Company-Id": "1"}
    )
    assert create_response.status_code == 200

    # List postings with company_id=2
    list_response = client.get(
        "/api/v1/finance/postings",
        headers={"X-Test-Company-Id": "2"}
    )
    assert list_response.status_code == 200
    data = list_response.json()

    # Since this is a new company_id and DB was just created for tests, it should be empty for company 2.
    assert isinstance(data, list)
    assert len(data) == 0
