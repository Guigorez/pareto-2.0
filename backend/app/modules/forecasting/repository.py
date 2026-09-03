"""Read normalized local sales rows for the forecasting pipeline.

Forecasting must consume the local synchronized database rather than opening a
new ERP connection during inference. ``SaleItem`` is the preferred source; the
legacy ``Sale.items`` JSON is used only for older orders that predate the
normalized table.
"""

from __future__ import annotations

import json
from collections import defaultdict
from collections.abc import Sequence
from datetime import date, datetime

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.modules.inventory.models import InventoryItemHistory
from app.modules.sales.models import Sale, SaleItem

from .series import (
    DemandSeries,
    SalesDemandRecord,
    StockSnapshot,
    _as_date,
    _normalize_text,
    aggregate_demand_series,
    is_terminal_sale_status,
)


def _validate_company_id(company_id: int) -> int:
    if (
        not isinstance(company_id, int)
        or isinstance(company_id, bool)
        or company_id <= 0
    ):
        raise ValueError("company_id must be a positive integer")
    return company_id


def _item_value(item: SaleItem | dict, *names: str):
    if isinstance(item, SaleItem):
        for name in names:
            value = getattr(item, name, None)
            if value is not None:
                return value
        return None
    for name in names:
        if name in item and item[name] is not None:
            return item[name]
    return None


def _legacy_items(raw_items: str | None) -> list[dict]:
    if not raw_items:
        return []
    try:
        parsed = json.loads(raw_items) if isinstance(raw_items, str) else raw_items
    except (TypeError, ValueError):
        return []
    if not isinstance(parsed, list):
        return []
    return [item for item in parsed if isinstance(item, dict)]


async def load_sales_demand_records(
    session: AsyncSession,
    company_id: int,
    start_date: date | datetime | str,
    end_date: date | datetime | str,
    *,
    sku: str | None = None,
    channel: str | None = None,
    include_terminal_statuses: bool = False,
) -> list[SalesDemandRecord]:
    """Load item-level sales observations from the local synchronized DB.

    The query is tenant-scoped and bounded by the sale issue date. Terminal
    orders are excluded by default, matching the sales analytics policy. Old
    sales without rows in ``sale_items`` fall back to their legacy JSON payload.
    """

    tenant_id = _validate_company_id(company_id)
    window_start = _as_date(start_date, "start_date")
    window_end = _as_date(end_date, "end_date")
    if window_start > window_end:
        raise ValueError("start_date cannot be after end_date")

    sku_filter = str(sku).strip() if sku is not None else None
    if sku_filter == "":
        raise ValueError("sku cannot be empty")
    channel_filter = _normalize_text(channel) if channel is not None else None

    sales_result = await session.execute(
        select(Sale)
        .where(
            Sale.company_id == tenant_id,
            Sale.issue_date >= window_start,
            Sale.issue_date <= window_end,
        )
        .order_by(Sale.issue_date, Sale.id)
    )
    sales = list(sales_result.scalars().all())
    if not sales:
        return []

    sale_ids = [sale.id for sale in sales if sale.id is not None]
    item_rows_by_sale: dict[int, list[SaleItem]] = defaultdict(list)
    if sale_ids:
        item_result = await session.execute(
            select(SaleItem).where(
                SaleItem.company_id == tenant_id,
                SaleItem.sale_id.in_(sale_ids),
            )
        )
        for item in item_result.scalars().all():
            item_rows_by_sale[item.sale_id].append(item)

    records: list[SalesDemandRecord] = []
    for sale in sales:
        if not include_terminal_statuses and is_terminal_sale_status(sale.status):
            continue
        if (
            channel_filter is not None
            and _normalize_text(sale.channel) != channel_filter
        ):
            continue

        item_rows: Sequence[SaleItem | dict] = item_rows_by_sale.get(sale.id or 0, [])
        if not item_rows:
            item_rows = _legacy_items(sale.items)
        for item in item_rows:
            raw_sku = _item_value(item, "code", "sku", "product_sku")
            if raw_sku is None:
                continue
            item_sku = str(raw_sku).strip()
            if not item_sku or (sku_filter is not None and item_sku != sku_filter):
                continue
            raw_quantity = _item_value(item, "quantity", "qty", "items_sold")
            if raw_quantity is None:
                continue
            records.append(
                SalesDemandRecord(
                    series_id=item_sku,
                    timestamp=sale.issue_date,
                    quantity=raw_quantity,
                    channel=sale.channel,
                    status=sale.status,
                    order_id=sale.erp_order_id,
                )
            )

    return records


async def load_demand_series(
    session: AsyncSession,
    company_id: int,
    start_date: date | datetime | str,
    end_date: date | datetime | str,
    *,
    frequency: str = "W",
    sku: str | None = None,
    channel: str | None = None,
    include_empty: bool = True,
    include_terminal_statuses: bool = False,
) -> dict[str, DemandSeries]:
    """Load local sales and return calendar-aligned demand series by SKU."""

    records = await load_sales_demand_records(
        session,
        company_id,
        start_date,
        end_date,
        sku=sku,
        # Apply the channel filter in the series layer so its provenance
        # metadata can count records that were intentionally excluded.
        channel=None,
        # Keep terminal rows in this internal call so the series metadata can
        # report how many observations were excluded by status.
        include_terminal_statuses=True,
    )
    material_ids = {
        int(record.series_id) for record in records if record.series_id.isdecimal()
    }
    stock_snapshots = await load_inventory_snapshots(
        session,
        company_id,
        start_date,
        end_date,
        material_ids=material_ids,
    )
    return aggregate_demand_series(
        records,
        start_date=start_date,
        end_date=end_date,
        frequency=frequency,
        channel=channel,
        include_empty=include_empty,
        exclude_terminal_statuses=not include_terminal_statuses,
        stock_snapshots=stock_snapshots,
    )


async def load_inventory_snapshots(
    session: AsyncSession,
    company_id: int,
    start_date: date | datetime | str,
    end_date: date | datetime | str,
    *,
    material_ids: set[int] | None = None,
) -> list[StockSnapshot]:
    """Load per-material inventory history used to flag stockout periods."""

    tenant_id = _validate_company_id(company_id)
    window_start = _as_date(start_date, "start_date")
    window_end = _as_date(end_date, "end_date")
    if window_start > window_end:
        raise ValueError("start_date cannot be after end_date")
    if material_ids is not None and any(
        not isinstance(material_id, int) or isinstance(material_id, bool)
        for material_id in material_ids
    ):
        raise ValueError("material_ids must contain integers")
    if material_ids == set():
        return []

    filters = [
        InventoryItemHistory.company_id == tenant_id,
        InventoryItemHistory.snapshot_date >= window_start,
        InventoryItemHistory.snapshot_date <= window_end,
    ]
    if material_ids is not None:
        filters.append(InventoryItemHistory.material_id.in_(sorted(material_ids)))

    result = await session.execute(
        select(InventoryItemHistory)
        .where(*filters)
        .order_by(
            InventoryItemHistory.snapshot_date,
            InventoryItemHistory.material_id,
        )
    )
    return [
        StockSnapshot(
            series_id=str(row.material_id),
            timestamp=row.snapshot_date,
            quantity=row.quantity,
            reserved=row.reserved,
            metadata={"material_id": row.material_id},
        )
        for row in result.scalars().all()
    ]


__all__ = [
    "load_demand_series",
    "load_inventory_snapshots",
    "load_sales_demand_records",
]
