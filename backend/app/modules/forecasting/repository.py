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
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import distinct, select

from app.modules.inventory.models import Inventory, InventoryHistory, InventoryItemHistory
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


async def _load_inventory_mapping(
    session: AsyncSession,
    company_id: int,
) -> tuple[dict[str, int], dict[int, str]]:
    """Return (sku_to_material_id, material_id_to_sku) for a tenant.

    Whitespace-padded ERP SKUs are stripped and indexed bidirectionally.
    """
    try:
        inv_result = await session.execute(
            select(Inventory.material_id, Inventory.sku).where(
                Inventory.company_id == company_id
            )
        )
        sku_to_mat: dict[str, int] = {}
        mat_to_sku: dict[int, str] = {}
        for mat_id, raw_sku in inv_result.all():
            mat_to_sku[mat_id] = str(mat_id)
            if raw_sku is not None:
                clean_sku = str(raw_sku).strip()
                if clean_sku:
                    sku_to_mat[clean_sku] = mat_id
                    mat_to_sku[mat_id] = clean_sku
        return sku_to_mat, mat_to_sku
    except Exception:
        return {}, {}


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

    sku_to_mat, mat_to_sku = await _load_inventory_mapping(session, tenant_id)
    candidate_skus: set[str] | None = None
    if sku_filter is not None:
        candidate_skus = {sku_filter}
        if sku_filter in sku_to_mat:
            candidate_skus.add(str(sku_to_mat[sku_filter]))
        if sku_filter.isdecimal() and int(sku_filter) in mat_to_sku:
            candidate_skus.add(mat_to_sku[int(sku_filter)])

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
            if not item_sku:
                continue
            if candidate_skus is not None:
                if item_sku not in candidate_skus:
                    continue
                series_id = sku_filter
            else:
                if item_sku.isdecimal() and int(item_sku) in mat_to_sku:
                    series_id = mat_to_sku[int(item_sku)]
                else:
                    series_id = item_sku

            raw_quantity = _item_value(item, "quantity", "qty", "items_sold")
            if raw_quantity is None:
                continue
            raw_price = _item_value(item, "price", "unit_price", "vlr_unitario")
            raw_discount = _item_value(item, "discount", "desconto", "vlr_desconto")
            item_metadata: dict[str, Any] = {}
            if raw_price is not None:
                try:
                    item_metadata["price"] = float(raw_price)
                except (ValueError, TypeError):
                    pass
            if raw_discount is not None:
                try:
                    item_metadata["discount"] = float(raw_discount)
                except (ValueError, TypeError):
                    pass

            records.append(
                SalesDemandRecord(
                    series_id=series_id,
                    timestamp=sale.issue_date,
                    quantity=raw_quantity,
                    channel=sale.channel,
                    status=sale.status,
                    order_id=sale.erp_order_id,
                    metadata=item_metadata,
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
    require_complete_snapshots: bool = False,
) -> dict[str, DemandSeries]:
    """Load local sales and return calendar-aligned demand series by SKU.

    ``require_complete_snapshots`` is used by operational audits. When true,
    omitted-stockout inference is allowed only on dates that also have an
    aggregate inventory snapshot; a missing aggregate is treated as unknown
    data rather than a catalogue-wide rupture.
    """

    tenant_id = _validate_company_id(company_id)
    sku_to_mat, mat_to_sku = await _load_inventory_mapping(session, tenant_id)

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
    material_ids: set[int] = set()
    for record in records:
        if record.series_id.isdecimal():
            material_ids.add(int(record.series_id))
        elif record.series_id in sku_to_mat:
            material_ids.add(sku_to_mat[record.series_id])

    if sku is not None:
        clean_sku = str(sku).strip()
        if clean_sku.isdecimal():
            material_ids.add(int(clean_sku))
        elif clean_sku in sku_to_mat:
            material_ids.add(sku_to_mat[clean_sku])

    stock_snapshots = await load_inventory_snapshots(
        session,
        company_id,
        start_date,
        end_date,
        material_ids=material_ids,
        material_to_sku=mat_to_sku,
        target_sku=str(sku).strip() if sku is not None else None,
        require_complete_snapshot=require_complete_snapshots,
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
    material_to_sku: dict[int, str] | None = None,
    target_sku: str | None = None,
    infer_omitted_stockouts: bool = True,
    require_complete_snapshot: bool = False,
) -> list[StockSnapshot]:
    """Load per-material inventory history used to flag stockout periods.

    When ``infer_omitted_stockouts=True``, dates where the tenant had an active
    daily inventory snapshot run, but this specific material had no record (because
    ERP sync queries omit materials with ESTOQUE <= 0), are inferred as stockouts
    with quantity=0.0. Dates prior to any tenant snapshot remain unobserved/unknown.
    With ``require_complete_snapshot=True``, an aggregate inventory snapshot must
    also exist for the date before omission inference is allowed.
    """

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
    rows = list(result.scalars().all())

    snapshots: list[StockSnapshot] = []
    recorded_combos: set[tuple[int, date]] = set()

    for row in rows:
        recorded_combos.add((row.material_id, row.snapshot_date))
        if target_sku is not None:
            snapshot_series_id = target_sku
        elif material_to_sku and row.material_id in material_to_sku:
            snapshot_series_id = material_to_sku[row.material_id]
        else:
            snapshot_series_id = str(row.material_id)

        snapshots.append(
            StockSnapshot(
                series_id=snapshot_series_id,
                timestamp=row.snapshot_date,
                quantity=row.quantity,
                reserved=row.reserved,
                metadata={"material_id": row.material_id},
            )
        )

    if infer_omitted_stockouts and material_ids:
        active_dates_result = await session.execute(
            select(distinct(InventoryItemHistory.snapshot_date)).where(
                InventoryItemHistory.company_id == tenant_id,
                InventoryItemHistory.snapshot_date >= window_start,
                InventoryItemHistory.snapshot_date <= window_end,
            )
        )
        active_snapshot_dates = set(active_dates_result.scalars().all())

        if require_complete_snapshot and active_snapshot_dates:
            # Inventory item rows are intentionally omitted by some ERP syncs
            # when quantity is zero. Only infer an omitted row when the tenant
            # also has a corresponding aggregate snapshot for that date. A
            # missing aggregate means the snapshot run itself is incomplete;
            # treating every absent SKU as a stockout would create a false
            # rupture across the catalogue.
            try:
                summary_result = await session.execute(
                    select(
                        InventoryHistory.snapshot_date,
                        InventoryHistory.total_items_count,
                    ).where(
                        InventoryHistory.company_id == tenant_id,
                        InventoryHistory.snapshot_date >= window_start,
                        InventoryHistory.snapshot_date <= window_end,
                    )
                )
            except Exception:
                complete_dates: set[date] = set()
            else:
                complete_dates = {
                    snapshot_date
                    for snapshot_date, item_count in summary_result.all()
                    if snapshot_date in active_snapshot_dates
                    and int(item_count or 0) > 0
                }
            active_snapshot_dates &= complete_dates

        if active_snapshot_dates:
            for mat_id in sorted(material_ids):
                if target_sku is not None:
                    snapshot_series_id = target_sku
                elif material_to_sku and mat_id in material_to_sku:
                    snapshot_series_id = material_to_sku[mat_id]
                else:
                    snapshot_series_id = str(mat_id)

                for active_date in active_snapshot_dates:
                    if (mat_id, active_date) not in recorded_combos:
                        snapshots.append(
                            StockSnapshot(
                                series_id=snapshot_series_id,
                                timestamp=active_date,
                                quantity=0.0,
                                reserved=0.0,
                                metadata={
                                    "material_id": mat_id,
                                    "inferred_stockout": True,
                                    "snapshot_completeness": (
                                        "verified" if require_complete_snapshot else "unknown"
                                    ),
                                },
                            )
                        )

    snapshots.sort(key=lambda s: (s.timestamp, s.series_id))
    return snapshots


__all__ = [
    "load_demand_series",
    "load_inventory_snapshots",
    "load_sales_demand_records",
]
