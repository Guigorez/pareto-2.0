"""Tests for purchase item deletion, container/operation scoping, and concurrency handling."""

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy.orm.exc import StaleDataError

from app.modules.purchase import service
from app.modules.purchase.models import PurchaseItem


class _MockResult:
    def __init__(self, value):
        self._value = value

    def scalar_one_or_none(self):
        return self._value

    def scalars(self):
        return self

    def first(self):
        return self._value

    def all(self):
        return [self._value] if self._value else []


@pytest.mark.asyncio
async def test_delete_purchase_item_not_found():
    """Deleting non-existent item returns False gracefully."""
    db = AsyncMock()
    db.execute.return_value = _MockResult(None)

    result = await service.delete_purchase_item(db, item_id=999, operation_id=1)
    assert result is False


@pytest.mark.asyncio
async def test_delete_purchase_item_success(monkeypatch):
    """Deleting item calls recalculate_operation and deletes item and its variants."""
    item = SimpleNamespace(
        id=123,
        operation_id=35,
        order_id=54,
    )
    db = AsyncMock()
    db.execute.return_value = _MockResult(item)
    db.flush = AsyncMock()
    db.delete = AsyncMock()

    recalc_mock = AsyncMock()
    monkeypatch.setattr(service, "recalculate_operation", recalc_mock)

    result = await service.delete_purchase_item(db, item_id=123, operation_id=35)
    assert result is True
    db.delete.assert_called_once_with(item)
    recalc_mock.assert_called_once_with(db, 35, commit=False)


@pytest.mark.asyncio
async def test_delete_purchase_item_handles_stale_data_error(monkeypatch):
    """Concurrent deletion triggering StaleDataError on flush is gracefully caught."""
    item = SimpleNamespace(
        id=123,
        operation_id=35,
        order_id=54,
    )
    db = AsyncMock()
    db.execute.return_value = _MockResult(item)
    db.flush = AsyncMock(side_effect=StaleDataError("Row already deleted"))
    db.delete = AsyncMock()

    result = await service.delete_purchase_item(db, item_id=123, operation_id=35)
    assert result is True
