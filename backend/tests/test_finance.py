import pytest_asyncio
import pytest
from datetime import date
from decimal import Decimal
from sqlmodel import SQLModel
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from app.modules.finance.models import FinancialPosting, PostingStatus, PostingType
from app.modules.finance.schemas import PostingCreate, PostingUpdate, RecurrenceCreate
from app.modules.finance.services import FinanceService

@pytest_asyncio.fixture
async def session():
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False}
    )
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
    async with AsyncSession(engine, expire_on_commit=False) as session:
        yield session
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.drop_all)

@pytest.mark.asyncio
async def test_create_posting(session):
    posting_in = PostingCreate(
        title="Test Invoice",
        category="Fixed Cost",
        due_date=date(2026, 11, 10),
        amount=Decimal("1200.00"),
        beneficiary="Acme",
        type=PostingType.PAYABLE
    )
    posting = await FinanceService.create_posting(session, posting_in, company_id=1)

    assert posting.id is not None
    assert posting.title == "Test Invoice"
    assert posting.status == PostingStatus.PENDING
    assert posting.attachments == "[]"

@pytest.mark.asyncio
async def test_create_recurrence(session):
    posting_in = PostingCreate(
        title="Monthly Service",
        category="Subscription",
        due_date=date(2026, 1, 10),
        amount=Decimal("500.00"),
        beneficiary="SaaS",
        type=PostingType.PAYABLE,
        recurrence=RecurrenceCreate(count=3, period="monthly")
    )

    first_posting = await FinanceService.create_posting(session, posting_in, company_id=1)

    assert first_posting.recurrence_id is not None
    assert first_posting.title == "Monthly Service (1/3)"

    # Needs a session commit or refresh since it's an async environment
    # but the creation function handles it. Let's just avoid accessing un-eager-loaded relationships
    # or ensure they're refreshed. Actually, wait.
    # We are accessing postings[0].title, which shouldn't trigger lazy loads.
    # Wait, the problem is access to a non-eager-loaded attribute.

    postings = await FinanceService.list_postings(session, company_id=1)
    assert len(postings) == 3

    assert postings[0].title == "Monthly Service (3/3)"
    assert str(postings[0].due_date) == "2026-03-10"

    assert postings[1].title == "Monthly Service (2/3)"
    assert str(postings[1].due_date) == "2026-02-10"

    assert postings[2].title == "Monthly Service (1/3)"
    assert str(postings[2].due_date) == "2026-01-10"

    recurrence_ids = {p.recurrence_id for p in postings}
    assert len(recurrence_ids) == 1
    assert list(recurrence_ids)[0] is not None

@pytest.mark.asyncio
async def test_list_postings(session):
    create_posting_1 = PostingCreate(
        title="P1", category="C", due_date=date(2026, 11, 10),
        amount=Decimal("100.00"), beneficiary="B", type=PostingType.PAYABLE
    )
    create_posting_2 = PostingCreate(
        title="P2", category="C", due_date=date(2026, 11, 12),
        amount=Decimal("200.00"), beneficiary="B", type=PostingType.PAYABLE
    )

    await FinanceService.create_posting(session, create_posting_1, company_id=1)
    await FinanceService.create_posting(session, create_posting_2, company_id=1)

    postings = await FinanceService.list_postings(session, company_id=1)
    assert len(postings) == 2

    assert postings[0].title == "P2"
    assert postings[1].title == "P1"

@pytest.mark.asyncio
async def test_update_posting_status(session):
    posting_in = PostingCreate(
        title="To Pay", category="C", due_date=date(2026, 11, 10),
        amount=Decimal("100.00"), beneficiary="B", type=PostingType.PAYABLE
    )
    posting = await FinanceService.create_posting(session, posting_in, company_id=1)

    update_data = PostingUpdate(status=PostingStatus.PAID)

    updated = await FinanceService.update_posting(session, posting, update_data)
    assert updated.status == PostingStatus.PAID
