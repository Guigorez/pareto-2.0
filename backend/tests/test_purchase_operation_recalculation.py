"""Regression tests for the operation mode recalculation transaction."""

from types import SimpleNamespace

import pytest

from app.modules.purchase import math_logic, service


class _Result:
    def __init__(self, value):
        self.value = value

    def scalars(self):
        return self

    def first(self):
        return self.value

    def all(self):
        return []


class _Session:
    def __init__(self, operation):
        self.operation = operation
        self.added = []
        self.commit_calls = 0

    async def execute(self, statement):
        query = str(statement)
        if "purchase_import_operation" in query:
            return _Result(self.operation)
        if "app_config" in query:
            return _Result([])
        if "purchase_definitive_cost" in query:
            return _Result(None)
        if "purchase_item" in query:
            return _Result([])
        raise AssertionError(f"Unexpected query: {query}")

    def add(self, value):
        self.added.append(value)

    async def commit(self):
        self.commit_calls += 1


def _operation_fixture():
    item = SimpleNamespace(
        order_id=10,
        variants=[],
        total_fob=100.0,
        freight_cost=1.0,
        insurance_cost=2.0,
        customs_value=3.0,
        ii_value=4.0,
        ipi_value=5.0,
        pis_value=6.0,
        cofins_value=7.0,
        siscomex_value=8.0,
        total_import_cost=9.0,
        final_total_cost=10.0,
        di_taxes_value=11.0,
        handling_cost=12.0,
    )
    container = SimpleNamespace(id=10, items=[item])
    operation = SimpleNamespace(
        id=23,
        calculation_mode="preco_definitivo",
        exchange_rate=5.0,
        items=[],
        containers=[container],
    )
    return operation


@pytest.mark.asyncio
async def test_recalculate_operation_can_leave_commit_to_the_caller(monkeypatch):
    operation = _operation_fixture()
    session = _Session(operation)
    monkeypatch.setattr(math_logic, "calculate_operation_math", lambda *args: None)

    result = await service.recalculate_operation(session, operation.id, commit=False)

    assert result is operation
    assert session.commit_calls == 0
    assert operation.containers[0].final_total_cost == 10.0


@pytest.mark.asyncio
async def test_recalculate_operation_keeps_standalone_commit_by_default(monkeypatch):
    operation = _operation_fixture()
    session = _Session(operation)
    monkeypatch.setattr(math_logic, "calculate_operation_math", lambda *args: None)

    await service.recalculate_operation(session, operation.id)

    assert session.commit_calls == 1
