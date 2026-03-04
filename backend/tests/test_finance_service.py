from datetime import date, timedelta
from unittest.mock import AsyncMock, MagicMock

import pytest
import pytest_asyncio

from app.modules.finance.models import (
    FinancialCategory,
    FinancialPosting,
    PostingStatus,
    PostingType,
)
from app.modules.finance.schemas import (
    CategoryCreate,
    CategoryUpdate,
    PostingCreate,
    PostingUpdate,
    RecurrenceCreate,
)
from app.modules.finance.services import CategoryService, FinanceService


@pytest_asyncio.fixture
def mock_session():
    session = AsyncMock()
    session.add = MagicMock()
    return session


@pytest.mark.asyncio
async def test_create_category(mock_session):
    category_in = CategoryCreate(
        name="Test Category", color="#000000", description="Test Description"
    )
    company_id = 1

    result = await CategoryService.create_category(
        mock_session, category_in, company_id
    )

    assert isinstance(result, FinancialCategory)
    assert result.name == "Test Category"
    assert result.color == "#000000"
    assert result.description == "Test Description"
    assert result.company_id == company_id
    mock_session.add.assert_called_once_with(result)
    mock_session.commit.assert_awaited_once()
    mock_session.refresh.assert_awaited_once_with(result)

@pytest.mark.asyncio
async def test_get_category(mock_session):
    company_id = 1
    category_id = 1
    db_category = FinancialCategory(id=category_id, name="Test", company_id=company_id)

    mock_scalars = MagicMock()
    mock_scalars.first.return_value = db_category

    mock_execute_result = MagicMock()
    mock_execute_result.scalars.return_value = mock_scalars

    mock_execute = AsyncMock()
    mock_execute.return_value = mock_execute_result
    mock_session.execute = mock_execute

    result = await CategoryService.get_category(mock_session, category_id, company_id)

    assert result is db_category
    mock_session.execute.assert_awaited_once()

@pytest.mark.asyncio
async def test_list_categories(mock_session):
    company_id = 1
    db_categories = [
        FinancialCategory(id=1, name="Cat 1", company_id=company_id),
        FinancialCategory(id=2, name="Cat 2", company_id=company_id)
    ]

    mock_scalars = MagicMock()
    mock_scalars.all.return_value = db_categories

    mock_execute_result = MagicMock()
    mock_execute_result.scalars.return_value = mock_scalars

    mock_execute = AsyncMock()
    mock_execute.return_value = mock_execute_result
    mock_session.execute = mock_execute

    result = await CategoryService.list_categories(mock_session, company_id)

    assert result == db_categories
    mock_session.execute.assert_awaited_once()

@pytest.mark.asyncio
async def test_update_category(mock_session):
    db_category = FinancialCategory(
        id=1, name="Old Name", color="#111111", company_id=1
    )
    category_in = CategoryUpdate(name="New Name", color="#222222")

    result = await CategoryService.update_category(
        mock_session, db_category, category_in
    )

    assert result.name == "New Name"
    assert result.color == "#222222"
    mock_session.add.assert_called_once_with(db_category)
    mock_session.commit.assert_awaited_once()
    mock_session.refresh.assert_awaited_once_with(db_category)

@pytest.mark.asyncio
async def test_delete_category(mock_session):
    db_category = FinancialCategory(id=1, name="To Delete", company_id=1)

    await CategoryService.delete_category(mock_session, db_category)

    mock_session.delete.assert_awaited_once_with(db_category)
    mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_create_posting_single(mock_session):
    posting_in = PostingCreate(
        type=PostingType.PAYABLE,
        title="Internet Bill",
        category="Utilities",
        due_date=date(2023, 10, 15),
        amount=100.50,
        beneficiary="ISP"
    )
    company_id = 1

    result = await FinanceService.create_posting(mock_session, posting_in, company_id)

    assert isinstance(result, FinancialPosting)
    assert result.title == "Internet Bill"
    assert result.type == PostingType.PAYABLE.value
    assert result.amount == 100.50
    assert result.company_id == company_id
    assert result.status == PostingStatus.PENDING.value

    mock_session.add.assert_called_once_with(result)
    mock_session.commit.assert_awaited_once()
    mock_session.refresh.assert_awaited_once_with(result)

@pytest.mark.asyncio
async def test_create_posting_recurrence(mock_session):
    posting_in = PostingCreate(
        type=PostingType.RECEIVABLE,
        title="Monthly Rent",
        category="Income",
        due_date=date(2023, 1, 1),
        amount=1500.0,
        beneficiary="Tenant",
        recurrence=RecurrenceCreate(count=3, period="monthly")
    )
    company_id = 1

    result = await FinanceService.create_posting(mock_session, posting_in, company_id)

    assert isinstance(result, FinancialPosting)
    assert "Monthly Rent" in result.title
    assert result.type == PostingType.RECEIVABLE.value
    assert result.recurrence_id is not None
    assert result.recurrence_period == "monthly"

    assert mock_session.add.call_count == 3

    # Check that due dates were correctly incremented
    added_postings = [call.args[0] for call in mock_session.add.call_args_list]
    assert added_postings[0].due_date == date(2023, 1, 1)
    assert added_postings[1].due_date == date(2023, 2, 1)
    assert added_postings[2].due_date == date(2023, 3, 1)

    assert added_postings[0].title == "Monthly Rent (1/3)"
    assert added_postings[1].title == "Monthly Rent (2/3)"
    assert added_postings[2].title == "Monthly Rent (3/3)"

    assert added_postings[0].recurrence_id == added_postings[1].recurrence_id
    assert added_postings[1].recurrence_id == added_postings[2].recurrence_id

    mock_session.commit.assert_awaited_once()
    mock_session.refresh.assert_awaited_once_with(result)

@pytest.mark.asyncio
async def test_get_posting(mock_session):
    company_id = 1
    posting_id = 1
    db_posting = FinancialPosting(
        id=posting_id, company_id=company_id, type="payable",
        title="Test", category="Test", due_date=date(2023, 1, 1),
        amount=100.0, beneficiary="Test"
    )

    mock_scalars = MagicMock()
    mock_scalars.first.return_value = db_posting

    mock_execute_result = MagicMock()
    mock_execute_result.scalars.return_value = mock_scalars

    mock_execute = AsyncMock()
    mock_execute.return_value = mock_execute_result
    mock_session.execute = mock_execute

    result = await FinanceService.get_posting(mock_session, posting_id, company_id)

    assert result is db_posting
    mock_session.execute.assert_awaited_once()

@pytest.mark.asyncio
async def test_list_postings_filters(mock_session):
    company_id = 1
    db_postings = [
        FinancialPosting(
            id=1, company_id=company_id, type="payable",
            title="Test", category="Test", due_date=date(2030, 1, 1),
            amount=100.0, beneficiary="Test", status="pending"
        )
    ]

    mock_scalars = MagicMock()
    mock_scalars.all.return_value = db_postings

    mock_execute_result = MagicMock()
    mock_execute_result.scalars.return_value = mock_scalars

    mock_execute = AsyncMock()
    mock_execute.return_value = mock_execute_result
    mock_session.execute = mock_execute

    # Test with filters
    result = await FinanceService.list_postings(
        session=mock_session,
        company_id=company_id,
        status=PostingStatus.PENDING,
        type=PostingType.PAYABLE,
        start_date=date(2030, 1, 1),
        end_date=date(2030, 12, 31)
    )

    assert result == db_postings
    mock_session.execute.assert_awaited_once()

@pytest.mark.asyncio
async def test_update_posting(mock_session):
    db_posting = FinancialPosting(
        id=1, company_id=1, type="payable",
        title="Old", category="Test", due_date=date(2023, 1, 1),
        amount=100.0, beneficiary="Test", status="pending"
    )
    posting_in = PostingUpdate(title="New", amount=200.0)

    result = await FinanceService.update_posting(mock_session, db_posting, posting_in)

    assert result.title == "New"
    assert result.amount == 200.0
    mock_session.add.assert_called_once_with(db_posting)
    mock_session.commit.assert_awaited_once()
    mock_session.refresh.assert_awaited_once_with(db_posting)

@pytest.mark.asyncio
async def test_delete_posting(mock_session):
    db_posting = FinancialPosting(
        id=1, company_id=1, type="payable",
        title="To Delete", category="Test", due_date=date(2023, 1, 1),
        amount=100.0, beneficiary="Test", status="pending"
    )

    await FinanceService.delete_posting(mock_session, db_posting)

    mock_session.delete.assert_awaited_once_with(db_posting)
    mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_create_posting_edge_case_count_0(mock_session):
    # Recurrence with count=0 should be handled like a regular single posting
    posting_in = PostingCreate(
        type=PostingType.PAYABLE,
        title="Zero Count",
        category="Test",
        due_date=date(2023, 1, 1),
        amount=100.0,
        beneficiary="Test",
        recurrence=RecurrenceCreate(count=0, period="monthly")
    )
    company_id = 1

    result = await FinanceService.create_posting(mock_session, posting_in, company_id)

    assert isinstance(result, FinancialPosting)
    assert result.title == "Zero Count"
    assert result.recurrence_id is None

    mock_session.add.assert_called_once_with(result)
    mock_session.commit.assert_awaited_once()
    mock_session.refresh.assert_awaited_once_with(result)

@pytest.mark.asyncio
async def test_create_posting_edge_case_negative_amount(mock_session):
    posting_in = PostingCreate(
        type=PostingType.PAYABLE,
        title="Negative Value",
        category="Test",
        due_date=date(2023, 1, 1),
        amount=-50.0,
        beneficiary="Test"
    )
    company_id = 1

    result = await FinanceService.create_posting(mock_session, posting_in, company_id)

    assert isinstance(result, FinancialPosting)
    assert result.amount == -50.0

    mock_session.add.assert_called_once_with(result)
    mock_session.commit.assert_awaited_once()

@pytest.mark.asyncio
async def test_list_postings_dynamic_overdue(mock_session):
    company_id = 1

    # A pending posting with a due date in the past
    past_date = date.today() - timedelta(days=5)
    db_posting = FinancialPosting(
        id=1, company_id=company_id, type="payable",
        title="Overdue Test", category="Test", due_date=past_date,
        amount=100.0, beneficiary="Test", status="pending"
    )

    mock_scalars = MagicMock()
    mock_scalars.all.return_value = [db_posting]

    mock_execute_result = MagicMock()
    mock_execute_result.scalars.return_value = mock_scalars

    mock_execute = AsyncMock()
    mock_execute.return_value = mock_execute_result
    mock_session.execute = mock_execute

    result = await FinanceService.list_postings(mock_session, company_id)

    assert len(result) == 1
    assert result[0].status == PostingStatus.OVERDUE

    mock_session.add.assert_called_once_with(db_posting)
    mock_session.commit.assert_awaited_once()

@pytest.mark.asyncio
async def test_update_posting_auto_pay(mock_session):
    db_posting = FinancialPosting(
        id=1, company_id=1, type="payable",
        title="Auto Pay Test", category="Test", due_date=date(2023, 1, 1),
        amount=100.0, beneficiary="Test", status="pending"
    )

    # Updating payment_date should automatically set status to PAID
    posting_in = PostingUpdate(payment_date=date(2023, 1, 5))

    result = await FinanceService.update_posting(mock_session, db_posting, posting_in)

    assert result.payment_date == date(2023, 1, 5)
    assert result.status == PostingStatus.PAID.value

    mock_session.add.assert_called_once_with(db_posting)
    mock_session.commit.assert_awaited_once()
