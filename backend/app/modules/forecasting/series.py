"""Build continuous demand series from normalized sales observations.

The forecasting providers operate on a single numeric vector. This module is
the boundary between operational sales rows and that vector: it normalizes
identifiers and dates, removes terminal orders, aggregates by calendar period
and preserves an ``observed`` mask so an empty period is not confused with a
period that was never available in the source data.
"""

from __future__ import annotations

import dataclasses
import unicodedata
from collections import defaultdict
from collections.abc import Iterable, Mapping
from datetime import date, datetime, timedelta
from typing import Any

import numpy as np

_SUPPORTED_FREQUENCIES = {"D", "W", "M"}
_FREQUENCY_ALIASES = {
    "DAY": "D",
    "DAILY": "D",
    "WEEK": "W",
    "WEEKLY": "W",
    "W-MON": "W",
    "W-SUN": "W",
    "MONTH": "M",
    "MONTHLY": "M",
}

# Keep this vocabulary aligned with the filters already used by the sales
# analytics and synchronization layers. Matching is accent-insensitive and
# substring-based because the ERP contains both codes and Portuguese labels.
_TERMINAL_STATUS_TOKENS = (
    "cancel",
    "canceled",
    "cancelled",
    "refund",
    "reembols",
    "return",
    "devolv",
    "estorn",
    "notfound",
    "to_confirm",
    "to confirm",
)


def _as_date(value: date | datetime | str, field: str = "date") -> date:
    """Normalize supported date representations to a calendar date."""

    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        text = value.strip()
        if not text:
            raise ValueError(f"{field} cannot be empty")
        try:
            return date.fromisoformat(text[:10])
        except ValueError as exc:
            raise ValueError(f"{field} must be an ISO date") from exc
    raise TypeError(f"{field} must be a date, datetime or ISO date string")


def _normalize_frequency(frequency: str) -> str:
    normalized = str(frequency).strip().upper()
    normalized = _FREQUENCY_ALIASES.get(normalized, normalized)
    if normalized not in _SUPPORTED_FREQUENCIES:
        choices = ", ".join(sorted(_SUPPORTED_FREQUENCIES))
        raise ValueError(f"unsupported frequency {frequency!r}; use one of {choices}")
    return normalized


def _normalize_text(value: str | None) -> str:
    """Normalize status/channel text for comparisons without changing output."""

    if value is None:
        return ""
    normalized = unicodedata.normalize("NFKD", str(value))
    return (
        "".join(char for char in normalized if not unicodedata.combining(char))
        .casefold()
        .strip()
    )


def is_terminal_sale_status(status: str | None) -> bool:
    """Return whether a sale status must be excluded from realized demand."""

    normalized = _normalize_text(status)
    return any(token in normalized for token in _TERMINAL_STATUS_TOKENS)


@dataclasses.dataclass(frozen=True)
class SalesDemandRecord:
    """One normalized sale-item observation used by the series builder."""

    series_id: str
    timestamp: date | datetime | str
    quantity: float
    channel: str | None = None
    status: str | None = None
    order_id: str | int | None = None
    metadata: Mapping[str, Any] = dataclasses.field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.series_id is None:
            raise ValueError("series_id cannot be empty")
        series_id = str(self.series_id).strip()
        if not series_id:
            raise ValueError("series_id cannot be empty")

        timestamp = _as_date(self.timestamp, "timestamp")
        try:
            quantity = float(self.quantity)
        except (TypeError, ValueError) as exc:
            raise ValueError("quantity must be numeric") from exc
        if np.isinf(quantity):
            raise ValueError("quantity cannot be infinite")

        object.__setattr__(self, "series_id", series_id)
        object.__setattr__(self, "timestamp", timestamp)
        object.__setattr__(self, "quantity", quantity)
        object.__setattr__(self, "metadata", dict(self.metadata))

    @classmethod
    def from_mapping(cls, record: Mapping[str, Any]) -> "SalesDemandRecord":
        """Create a record from ERP/local-row naming conventions."""

        def first_value(*names: str) -> Any:
            for name in names:
                if name in record and record[name] is not None:
                    return record[name]
            return None

        raw_series_id = first_value(
            "series_id", "sku", "product_sku", "code", "item_code"
        )
        raw_timestamp = first_value("timestamp", "date", "issue_date", "sale_date")
        raw_quantity = first_value("quantity", "qty", "items_sold")
        if raw_series_id is None:
            raise ValueError("sales record requires series_id, sku or code")
        if raw_timestamp is None:
            raise ValueError("sales record requires timestamp, date or issue_date")
        if raw_quantity is None:
            raise ValueError("sales record requires quantity")

        return cls(
            series_id=str(raw_series_id),
            timestamp=raw_timestamp,
            quantity=raw_quantity,
            channel=first_value("channel", "marketplace"),
            status=first_value("status", "sale_status"),
            order_id=first_value("order_id", "erp_order_id", "sale_id"),
            metadata=record.get("metadata", {}),
        )


@dataclasses.dataclass(frozen=True)
class StockSnapshot:
    """Inventory availability observed for one SKU on one calendar date."""

    series_id: str
    timestamp: date | datetime | str
    quantity: float
    reserved: float = 0.0
    metadata: Mapping[str, Any] = dataclasses.field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.series_id is None:
            raise ValueError("series_id cannot be empty")
        series_id = str(self.series_id).strip()
        if not series_id:
            raise ValueError("series_id cannot be empty")
        timestamp = _as_date(self.timestamp, "timestamp")
        try:
            quantity = float(self.quantity)
            reserved = float(self.reserved)
        except (TypeError, ValueError) as exc:
            raise ValueError("stock quantity and reserved must be numeric") from exc
        if not np.isfinite(quantity) or not np.isfinite(reserved):
            raise ValueError("stock quantity and reserved must be finite")

        object.__setattr__(self, "series_id", series_id)
        object.__setattr__(self, "timestamp", timestamp)
        object.__setattr__(self, "quantity", quantity)
        object.__setattr__(self, "reserved", reserved)
        object.__setattr__(self, "metadata", dict(self.metadata))

    @property
    def available_quantity(self) -> float:
        """Quantity available after subtracting reservations."""

        return float(self.quantity - self.reserved)

    def is_stockout(self, threshold: float = 0.0) -> bool:
        """Return whether available quantity is at or below the threshold."""

        return self.available_quantity <= float(threshold)

    @classmethod
    def from_mapping(cls, record: Mapping[str, Any]) -> "StockSnapshot":
        """Create a snapshot from local/ERP naming conventions."""

        def first_value(*names: str) -> Any:
            for name in names:
                if name in record and record[name] is not None:
                    return record[name]
            return None

        raw_series_id = first_value(
            "series_id", "sku", "product_sku", "material_id", "code"
        )
        raw_timestamp = first_value("timestamp", "date", "snapshot_date")
        raw_quantity = first_value("quantity", "stock_quantity", "stock")
        if raw_series_id is None:
            raise ValueError("stock snapshot requires series_id or material_id")
        if raw_timestamp is None:
            raise ValueError("stock snapshot requires timestamp or snapshot_date")
        if raw_quantity is None:
            raise ValueError("stock snapshot requires quantity")

        return cls(
            series_id=str(raw_series_id),
            timestamp=raw_timestamp,
            quantity=raw_quantity,
            reserved=first_value("reserved", "reserved_quantity") or 0.0,
            metadata=record.get("metadata", {}),
        )


@dataclasses.dataclass(frozen=True)
class DemandSeries:
    """A continuous, calendar-aligned demand vector for one SKU."""

    series_id: str
    dates: tuple[date, ...]
    values: np.ndarray
    observed: tuple[bool, ...]
    frequency: str = "W"
    metadata: Mapping[str, Any] = dataclasses.field(default_factory=dict)
    stockout: tuple[bool | None, ...] = ()
    prices: tuple[float, ...] = ()
    relative_prices: tuple[float, ...] = ()

    def __post_init__(self) -> None:
        if self.series_id is None:
            raise ValueError("series_id cannot be empty")
        series_id = str(self.series_id).strip()
        if not series_id:
            raise ValueError("series_id cannot be empty")

        dates = tuple(_as_date(value, "dates") for value in self.dates)
        if not dates:
            raise ValueError("dates must contain at least one period")
        if any(left >= right for left, right in zip(dates, dates[1:])):
            raise ValueError("dates must be strictly increasing")

        values = np.asarray(self.values, dtype=np.float64)
        if values.ndim != 1 or values.size != len(dates):
            raise ValueError("values must be one-dimensional and match dates")
        if not np.isfinite(values).all():
            raise ValueError("values must be finite")

        observed = tuple(bool(value) for value in self.observed)
        if len(observed) != len(dates):
            raise ValueError("observed must match dates")

        stockout_values = tuple(self.stockout)
        if not stockout_values:
            stockout = (None,) * len(dates)
        else:
            if len(stockout_values) != len(dates):
                raise ValueError("stockout must match dates")
            stockout_list: list[bool | None] = []
            for value in stockout_values:
                if value is None:
                    stockout_list.append(None)
                elif isinstance(value, bool):
                    stockout_list.append(value)
                else:
                    raise ValueError(
                        "stockout must contain True, False or None per date"
                    )
            stockout = tuple(stockout_list)

        prices = tuple(float(p) for p in self.prices) if self.prices else ()
        if prices and len(prices) != len(dates):
            raise ValueError("prices must match dates length")
        relative_prices = (
            tuple(float(p) for p in self.relative_prices)
            if self.relative_prices
            else ()
        )
        if relative_prices and len(relative_prices) != len(dates):
            raise ValueError("relative_prices must match dates length")

        frequency = _normalize_frequency(self.frequency)
        object.__setattr__(self, "series_id", series_id)
        object.__setattr__(self, "dates", dates)
        object.__setattr__(self, "values", values.copy())
        object.__setattr__(self, "observed", observed)
        object.__setattr__(self, "stockout", stockout)
        object.__setattr__(self, "prices", prices)
        object.__setattr__(self, "relative_prices", relative_prices)
        object.__setattr__(self, "frequency", frequency)
        object.__setattr__(self, "metadata", dict(self.metadata))

    @property
    def context_length(self) -> int:
        return int(self.values.size)

    @property
    def observed_periods(self) -> int:
        return sum(self.observed)

    @property
    def total_quantity(self) -> float:
        return float(np.sum(self.values))

    @property
    def stockout_periods(self) -> int:
        return sum(value is True for value in self.stockout)

    @property
    def unknown_stock_periods(self) -> int:
        return sum(value is None for value in self.stockout)

    def uncensored_values(
        self,
        window: int = 4,
        *,
        allow_future: bool = False,
    ) -> np.ndarray:
        """Return demand values with stockout-censored periods adjusted.

        When a period suffered a stockout (``stockout[i] is True``), realized sales
        are censored from above (often 0.0 if entirely out of stock, or partial sales
        if stock depleted mid-period).

        This method lifts/imputes the value during stockout periods using the
        moving average of the preceding valid in-stock periods.  Future
        observations are excluded by default so the result is safe for a
        rolling-origin backtest.  ``allow_future=True`` is retained only for
        exploratory retrospective analysis.
        """
        raw = self.values.copy()
        if not any(v is True for v in self.stockout):
            return raw

        adjusted = raw.copy()
        in_stock_mask = np.array([v is False for v in self.stockout], dtype=bool)
        series_fallback = (
            float(np.mean(raw[in_stock_mask]))
            if in_stock_mask.any()
            else (float(np.mean(raw[raw > 0])) if (raw > 0).any() else 0.0)
        )

        for i, is_so in enumerate(self.stockout):
            if is_so is True:
                start_idx = max(0, i - window)
                valid_preceding = [
                    raw[j]
                    for j in range(start_idx, i)
                    if self.stockout[j] is False and raw[j] > 0
                ]
                if valid_preceding:
                    expected = float(np.mean(valid_preceding))
                elif allow_future:
                    valid_future = [
                        raw[j]
                        for j in range(i + 1, min(len(raw), i + window + 1))
                        if self.stockout[j] is False and raw[j] > 0
                    ]
                    expected = (
                        float(np.mean(valid_future))
                        if valid_future
                        else series_fallback
                    )
                else:
                    prior_valid = [
                        raw[j]
                        for j in range(0, i)
                        if self.stockout[j] is False and raw[j] > 0
                    ]
                    expected = float(np.mean(prior_valid)) if prior_valid else 0.0

                adjusted[i] = max(raw[i], expected)

        return adjusted

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-friendly series representation."""

        return {
            "series_id": self.series_id,
            "frequency": self.frequency,
            "dates": [period.isoformat() for period in self.dates],
            "values": self.values.tolist(),
            "observed": list(self.observed),
            "stockout": list(self.stockout),
            "prices": list(self.prices),
            "relative_prices": list(self.relative_prices),
            "metadata": dict(self.metadata),
        }


def _period_start(value: date, frequency: str) -> date:
    if frequency == "D":
        return value
    if frequency == "W":
        return value - timedelta(days=value.weekday())
    return value.replace(day=1)


def _next_period(value: date, frequency: str) -> date:
    if frequency in {"D", "W"}:
        return value + timedelta(days=1 if frequency == "D" else 7)
    if value.month == 12:
        return value.replace(year=value.year + 1, month=1)
    return value.replace(month=value.month + 1)


def _periods_between(start: date, end: date, frequency: str) -> tuple[date, ...]:
    periods: list[date] = []
    current = start
    while current <= end:
        periods.append(current)
        current = _next_period(current, frequency)
    return tuple(periods)


def future_periods(
    last_period: date | datetime | str,
    frequency: str,
    horizon: int,
) -> tuple[date, ...]:
    """Return calendar period starts immediately after a series' last period."""

    if not isinstance(horizon, int) or isinstance(horizon, bool) or horizon <= 0:
        raise ValueError("horizon must be a positive integer")
    normalized_frequency = _normalize_frequency(frequency)
    current = _period_start(_as_date(last_period, "last_period"), normalized_frequency)
    periods: list[date] = []
    for _ in range(horizon):
        current = _next_period(current, normalized_frequency)
        periods.append(current)
    return tuple(periods)


def _coerce_record(record: SalesDemandRecord | Mapping[str, Any]) -> SalesDemandRecord:
    if isinstance(record, SalesDemandRecord):
        return record
    if isinstance(record, Mapping):
        return SalesDemandRecord.from_mapping(record)
    raise TypeError("records must contain SalesDemandRecord or mapping values")


def _coerce_stock_snapshot(
    snapshot: StockSnapshot | Mapping[str, Any],
) -> StockSnapshot:
    if isinstance(snapshot, StockSnapshot):
        return snapshot
    if isinstance(snapshot, Mapping):
        return StockSnapshot.from_mapping(snapshot)
    raise TypeError("stock_snapshots must contain StockSnapshot or mapping values")


def aggregate_demand_series(
    records: Iterable[SalesDemandRecord | Mapping[str, Any]],
    *,
    start_date: date | datetime | str | None = None,
    end_date: date | datetime | str | None = None,
    frequency: str = "W",
    channel: str | None = None,
    include_empty: bool = True,
    exclude_terminal_statuses: bool = True,
    stock_snapshots: Iterable[StockSnapshot | Mapping[str, Any]] | None = None,
    stockout_threshold: float = 0.0,
) -> dict[str, DemandSeries]:
    """Aggregate sales-item records into continuous series by SKU.

    The default weekly calendar is Monday-anchored. Empty periods between the
    requested bounds are emitted as zero with ``observed=False``. A zero-value
    record that really arrived from the source is emitted as zero with
    ``observed=True``. This distinction is essential for identifying gaps and
    stockout-censored demand later in the pipeline.
    """

    normalized_frequency = _normalize_frequency(frequency)
    requested_start = (
        _as_date(start_date, "start_date") if start_date is not None else None
    )
    requested_end = _as_date(end_date, "end_date") if end_date is not None else None
    if (
        requested_start is not None
        and requested_end is not None
        and requested_start > requested_end
    ):
        raise ValueError("start_date cannot be after end_date")

    parsed_records = [_coerce_record(record) for record in records]
    parsed_stock_snapshots = [
        _coerce_stock_snapshot(snapshot) for snapshot in (stock_snapshots or [])
    ]
    if not parsed_records and not parsed_stock_snapshots:
        return {}

    timestamps = [record.timestamp for record in parsed_records] + [
        snapshot.timestamp for snapshot in parsed_stock_snapshots
    ]
    data_start = min(timestamps)
    data_end = max(timestamps)
    range_start = requested_start or data_start
    range_end = requested_end or data_end
    if range_start > range_end:
        raise ValueError("start_date cannot be after end_date")

    global_periods = _periods_between(
        _period_start(range_start, normalized_frequency),
        _period_start(range_end, normalized_frequency),
        normalized_frequency,
    )
    channel_filter = _normalize_text(channel) if channel is not None else None
    buckets: dict[str, dict[date, float]] = defaultdict(lambda: defaultdict(float))
    price_revenues: dict[str, dict[date, float]] = defaultdict(
        lambda: defaultdict(float)
    )
    price_quantities: dict[str, dict[date, float]] = defaultdict(
        lambda: defaultdict(float)
    )
    observed_periods: dict[str, set[date]] = defaultdict(set)
    stock_states: dict[str, dict[date, list[bool]]] = defaultdict(
        lambda: defaultdict(list)
    )
    stats: dict[str, dict[str, int]] = defaultdict(
        lambda: {
            "input_records": 0,
            "excluded_terminal_records": 0,
            "excluded_channel_records": 0,
            "excluded_out_of_range_records": 0,
            "skipped_non_finite_quantities": 0,
            "stock_snapshot_count": 0,
            "stockout_snapshot_count": 0,
            "excluded_stock_out_of_range": 0,
        }
    )

    for record in parsed_records:
        record_stats = stats[record.series_id]
        record_stats["input_records"] += 1
        if record.timestamp < range_start or record.timestamp > range_end:
            record_stats["excluded_out_of_range_records"] += 1
            continue
        if (
            channel_filter is not None
            and _normalize_text(record.channel) != channel_filter
        ):
            record_stats["excluded_channel_records"] += 1
            continue
        if exclude_terminal_statuses and is_terminal_sale_status(record.status):
            record_stats["excluded_terminal_records"] += 1
            continue
        if not np.isfinite(record.quantity):
            record_stats["skipped_non_finite_quantities"] += 1
            continue

        period = _period_start(record.timestamp, normalized_frequency)
        buckets[record.series_id][period] += record.quantity
        observed_periods[record.series_id].add(period)

        item_price = (
            record.metadata.get("price") if hasattr(record, "metadata") else None
        )
        if item_price is not None:
            try:
                p_val = float(item_price)
                if p_val > 0.0 and record.quantity > 0.0:
                    price_revenues[record.series_id][period] += p_val * record.quantity
                    price_quantities[record.series_id][period] += record.quantity
            except (ValueError, TypeError):
                pass

    threshold = float(stockout_threshold)
    if not np.isfinite(threshold):
        raise ValueError("stockout_threshold must be finite")
    for snapshot in parsed_stock_snapshots:
        snapshot_stats = stats[snapshot.series_id]
        if snapshot.timestamp < range_start or snapshot.timestamp > range_end:
            snapshot_stats["excluded_stock_out_of_range"] += 1
            continue
        period = _period_start(snapshot.timestamp, normalized_frequency)
        state = snapshot.is_stockout(threshold)
        stock_states[snapshot.series_id][period].append(state)
        snapshot_stats["stock_snapshot_count"] += 1
        snapshot_stats["stockout_snapshot_count"] += int(state)

    series: dict[str, DemandSeries] = {}
    for series_id in sorted(set(buckets) | set(stock_states)):
        periods = (
            global_periods
            if include_empty
            else tuple(
                sorted(set(observed_periods[series_id]) | set(stock_states[series_id]))
            )
        )
        if not periods:
            continue
        values = np.zeros(len(periods), dtype=np.float64)
        period_indexes = {period: index for index, period in enumerate(periods)}
        for period, quantity in buckets[series_id].items():
            if period in period_indexes:
                values[period_indexes[period]] = quantity
        observed = tuple(period in observed_periods[series_id] for period in periods)
        stockout = tuple(
            (
                True
                if any(stock_states[series_id].get(period, ()))
                else False
                if period in stock_states[series_id]
                else None
            )
            for period in periods
        )
        has_prices = any(price_quantities[series_id].values())
        if has_prices:
            raw_prices = np.full(len(periods), np.nan, dtype=np.float64)
            for period, q in price_quantities[series_id].items():
                if period in period_indexes and q > 0.0:
                    raw_prices[period_indexes[period]] = (
                        price_revenues[series_id][period] / q
                    )

            # Forward fill
            last_p = np.nan
            for idx in range(len(raw_prices)):
                if np.isnan(raw_prices[idx]):
                    raw_prices[idx] = last_p
                else:
                    last_p = raw_prices[idx]

            # Backward fill for leading NaNs
            first_p = np.nan
            for idx in reversed(range(len(raw_prices))):
                if not np.isnan(raw_prices[idx]):
                    first_p = raw_prices[idx]
                elif np.isnan(raw_prices[idx]) and not np.isnan(first_p):
                    raw_prices[idx] = first_p

            valid_p_mask = ~np.isnan(raw_prices)
            if valid_p_mask.any():
                med_p = float(np.median(raw_prices[valid_p_mask]))
                raw_prices[~valid_p_mask] = med_p
                prices_tuple = tuple(float(p) for p in raw_prices)
                denom = med_p if med_p > 0.0 else 1.0
                rel_prices_tuple = tuple(float(p / denom) for p in raw_prices)
            else:
                prices_tuple = ()
                rel_prices_tuple = ()
        else:
            prices_tuple = ()
            rel_prices_tuple = ()

        series[series_id] = DemandSeries(
            series_id=series_id,
            dates=periods,
            values=values,
            observed=observed,
            stockout=stockout,
            prices=prices_tuple,
            relative_prices=rel_prices_tuple,
            frequency=normalized_frequency,
            metadata={
                **stats[series_id],
                "frequency": normalized_frequency,
                "requested_start": range_start.isoformat(),
                "requested_end": range_end.isoformat(),
                "observed_periods": sum(observed),
                "calendar_periods": len(periods),
                "stockout_periods": sum(value is True for value in stockout),
                "unknown_stock_periods": sum(value is None for value in stockout),
                "stockout_threshold": threshold,
                "channel_filter": channel,
                "exclude_terminal_statuses": exclude_terminal_statuses,
            },
        )

    return series


__all__ = [
    "DemandSeries",
    "SalesDemandRecord",
    "StockSnapshot",
    "aggregate_demand_series",
    "future_periods",
    "is_terminal_sale_status",
]
