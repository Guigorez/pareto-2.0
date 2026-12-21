"""Regression tests for batched purchase-to-SOP synchronization."""

from datetime import datetime
from types import SimpleNamespace

import pytest

from app.modules.purchase.sync_service import sync_operations_to_sop


class _Result:
    def __init__(self, rows: list[SimpleNamespace]) -> None:
        self.rows = rows

    def scalars(self) -> "_Result":
        return self

    def all(self) -> list[SimpleNamespace]:
        return self.rows


class _Session:
    def __init__(self) -> None:
        self.execute_calls = 0
        self.added: list[SimpleNamespace] = []
        self.target = SimpleNamespace(
            material_id=42,
            year=2026,
            month=8,
            planned_purchase_qty=1,
        )

    async def execute(self, statement: object) -> _Result:
        self.execute_calls += 1
        query = str(statement)
        if "purchase_import_operation" in query:
            return _Result(
                [
                    SimpleNamespace(id=1, name="OP-1", date_entregue=datetime(2026, 8, 1)),
                    SimpleNamespace(id=2, name="OP-2", date_entregue=datetime(2026, 8, 2)),
                ]
            )
        if "purchase_order" in query:
            return _Result(
                [
                    SimpleNamespace(id=10, operation_id=1),
                    SimpleNamespace(id=11, operation_id=2),
                ]
            )
        if "purchase_item" in query:
            return _Result(
                [
                    SimpleNamespace(
                        order_id=10,
                        product_sku=" SKU-1 ",
                        product_name="Produto 1",
                        quantity=2,
                    ),
                    SimpleNamespace(
                        order_id=11,
                        product_sku="SKU-1",
                        product_name="Produto 1",
                        quantity=3,
                    ),
                ]
            )
        if "sop_targets" in query:
            return _Result([self.target])
        if "inventory" in query:
            return _Result([SimpleNamespace(sku=" SKU-1 ", material_id=42)])
        raise AssertionError(f"Unexpected query: {query}")

    def add(self, value: SimpleNamespace) -> None:
        self.added.append(value)

    async def commit(self) -> None:
        return None


@pytest.mark.asyncio
async def test_sync_operations_batches_parent_and_inventory_queries() -> None:
    session = _Session()

    result = await sync_operations_to_sop(
        session,
        company_id=7,
        operation_ids=[1, 2],
        mode="overwrite",
    )

    assert result["skipped"] == []
    assert result["synced"] == [
        {"material_id": 42, "sku": "SKU-1", "qty": 5, "year": 2026, "month": 8}
    ]
    assert session.target.planned_purchase_qty == 5
    assert session.execute_calls == 5
