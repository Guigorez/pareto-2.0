"""Focused tests for inventory profile bulk operations."""

from app.modules.inventory.models import ProductProfile
from app.modules.inventory.product_profile_service import (
    BulkVisibilityPayload,
    ProductProfileService,
)


class _ScalarResult:
    def __init__(self, rows: list[ProductProfile]) -> None:
        self.rows = rows

    def scalars(self) -> "_ScalarResult":
        return self

    def all(self) -> list[ProductProfile]:
        return self.rows


class _Session:
    def __init__(self, rows: list[ProductProfile]) -> None:
        self.rows = rows
        self.execute_calls = 0
        self.added: list[ProductProfile] = []
        self.commits = 0

    def execute(self, _statement: object) -> _ScalarResult:
        self.execute_calls += 1
        return _ScalarResult(self.rows)

    def add(self, profile: ProductProfile) -> None:
        self.added.append(profile)

    def commit(self) -> None:
        self.commits += 1


def test_bulk_visibility_loads_profiles_with_one_query() -> None:
    existing = ProductProfile(company_id=7, product_sku="SKU-1")
    session = _Session([existing])

    updated = ProductProfileService.bulk_toggle_visibility(
        session,
        company_id=7,
        payload=BulkVisibilityPayload(
            skus=[" SKU-1 ", "SKU-2", "SKU-2"],
            is_hidden=True,
        ),
    )

    assert updated == 2
    assert session.execute_calls == 1
    assert session.commits == 1
    assert existing.is_hidden is True
    assert [profile.product_sku for profile in session.added] == ["SKU-1", "SKU-2"]
