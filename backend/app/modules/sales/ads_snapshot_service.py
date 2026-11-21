from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta
from typing import Dict, Iterable, List, Optional, Tuple

import structlog
from sqlalchemy import func, text as sa_text
from sqlmodel import Session, select

from app.core.time import utcnow
from app.modules.inventory.models import Inventory
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.models import AdSpend, AdsDailySnapshot, AdsSafetyProfile, Sale

log = structlog.get_logger("ads_snapshot")


SNAPSHOT_CHANNEL = "GLOBAL"
DEFAULT_SAFETY_WINDOW_DAYS = 90
_CANCELLED_STATUS_TOKENS = (
    "cancel",
    "cancelad",
    "cancelled",
    "canceled",
    "estorn",
    "devol",
    "devold",
    "chargeback",
)


class AdsSnapshotService:
    @staticmethod
    def _estimate_ads_revenue(
        total_revenue: float,
        total_orders: int,
        orders_with_ads: int,
    ) -> float:
        if total_revenue <= 0 or total_orders <= 0 or orders_with_ads <= 0:
            return 0.0

        attributed_share = min(orders_with_ads, total_orders) / total_orders
        return round(total_revenue * attributed_share, 2)

    @staticmethod
    def list_daily_snapshots(
        session: Session,
        company_id: int,
        start_date: date,
        end_date: date,
        product_sku: Optional[str] = None,
        channel: Optional[str] = None,
        refresh: bool = False,
        commit: bool = True,
    ) -> List[AdsDailySnapshot]:
        if refresh:
            return AdsSnapshotService.rebuild_daily_snapshots(
                session=session,
                company_id=company_id,
                start_date=start_date,
                end_date=end_date,
                product_sku=product_sku,
                channel=channel,
                commit=commit,
            )

        query = select(AdsDailySnapshot).where(
            AdsDailySnapshot.company_id == company_id,
            AdsDailySnapshot.snapshot_date >= start_date,
            AdsDailySnapshot.snapshot_date <= end_date,
        )
        if product_sku:
            query = query.where(AdsDailySnapshot.product_sku == product_sku.strip())
        if channel:
            query = query.where(AdsDailySnapshot.channel == channel.upper())

        records = session.execute(
            query.order_by(AdsDailySnapshot.snapshot_date, AdsDailySnapshot.product_sku)
        ).scalars().all()

        if records:
            return records

        return AdsSnapshotService.rebuild_daily_snapshots(
            session=session,
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
            product_sku=product_sku,
            channel=channel,
            commit=commit,
        )

    @staticmethod
    def rebuild_daily_snapshots(
        session: Session,
        company_id: int,
        start_date: date,
        end_date: date,
        product_sku: Optional[str] = None,
        channel: Optional[str] = None,
        commit: bool = True,
    ) -> List[AdsDailySnapshot]:
        try:
            return AdsSnapshotService._rebuild_daily_snapshots_impl(
                session, company_id, start_date, end_date, product_sku, channel, commit=commit
            )
        except Exception as e:
            log.exception("ads_snapshot.rebuild_failed", company_id=company_id, error=str(e))
            raise

    @staticmethod
    def _rebuild_daily_snapshots_impl(
        session: Session,
        company_id: int,
        start_date: date,
        end_date: date,
        product_sku: Optional[str] = None,
        channel: Optional[str] = None,
        commit: bool = True,
    ) -> List[AdsDailySnapshot]:
        # Normalize inputs to date
        if isinstance(start_date, datetime):
            start_date = start_date.date()
        if isinstance(end_date, datetime):
            end_date = end_date.date()

        sku_filter = product_sku.strip() if product_sku else None
        channel_filter = channel.upper() if channel else SNAPSHOT_CHANNEL

        spend_records = session.execute(
            select(AdSpend).where(
                AdSpend.company_id == company_id,
                AdSpend.spend_date >= start_date,
                AdSpend.spend_date <= end_date,
            )
        ).scalars().all()

        sku_aliases, material_to_sku = AdsSnapshotService._load_sku_aliases(session, company_id)

        spend_map: Dict[Tuple[date, str, str], Dict[str, float | int | Optional[str]]] = defaultdict(
            lambda: {
                "budget_amount": 0.0,
                "spent_amount": 0.0,
                "gross_orders_with_ads": 0,
                "marketplace": None,
            }
        )

        for record in spend_records:
            # Normalize spend_date to date object
            spend_date = record.spend_date.date() if isinstance(record.spend_date, datetime) else record.spend_date
            
            clean_sku = (record.product_sku or "").strip()
            canonical_sku = sku_aliases.get(clean_sku, clean_sku)
            if not canonical_sku:
                continue
            if sku_filter and canonical_sku != sku_filter:
                continue

            key = (spend_date, canonical_sku, SNAPSHOT_CHANNEL)
            spend_map[key]["budget_amount"] += float(record.budget or 0.0)
            spend_map[key]["spent_amount"] += float(record.spent or 0.0)
            spend_map[key]["gross_orders_with_ads"] += int(record.orders_with_ads or 0)
            if not spend_map[key]["marketplace"] and record.marketplace:
                spend_map[key]["marketplace"] = record.marketplace

        safety_window_start = min(start_date, end_date - timedelta(days=DEFAULT_SAFETY_WINDOW_DAYS - 1))

        # -----------------------------------------------------------------------
        # Use SQL aggregation via sale_items JOIN sales.
        # Avoids loading thousands of Sale objects with JSON items into memory.
        # -----------------------------------------------------------------------
        cancelled_tokens_sql = " OR ".join(
            [f"LOWER(s.status) LIKE '%%{tok}%%'" for tok in _CANCELLED_STATUS_TOKENS]
        )

        sku_filter_clause = ""
        params: dict = {
            "company_id": company_id,
            "safety_start": safety_window_start,
            "end_date": end_date,
            "start_date": start_date,
        }
        if sku_filter:
            sku_filter_clause = "AND si.code = :sku_filter"
            params["sku_filter"] = sku_filter

        raw_sql = sa_text(f"""
            SELECT
                DATE(s.issue_date) AS sale_date,
                si.code            AS sku_code,
                s.id               AS sale_id,
                (si.price * si.quantity) AS revenue,
                CASE WHEN ({cancelled_tokens_sql}) THEN 1 ELSE 0 END AS is_cancelled
            FROM sale_items si
            JOIN sales s ON si.sale_id = s.id
            WHERE si.company_id = :company_id
              AND s.issue_date >= :safety_start
              AND s.issue_date <= :end_date
              AND si.code IS NOT NULL
              AND si.code != ''
              {sku_filter_clause}
        """)

        rows = session.execute(raw_sql, params).fetchall()

        sales_map: Dict[Tuple[date, str, str], Dict[str, float | int | set[int]]] = defaultdict(
            lambda: {
                "gross_orders": set(),
                "valid_orders": set(),
                "cancelled_orders": set(),
                "gross_revenue": 0.0,
                "valid_revenue": 0.0,
                "cancelled_revenue": 0.0,
            }
        )
        safety_stats_raw: Dict[str, Dict[str, set | float]] = defaultdict(
            lambda: {
                "gross_orders": set(),
                "cancelled_orders": set(),
                "gross_revenue": 0.0,
                "cancelled_revenue": 0.0,
            }
        )

        for row in rows:
            row_date = row.sale_date
            if isinstance(row_date, datetime):
                row_date = row_date.date()
            elif isinstance(row_date, str):
                row_date = date.fromisoformat(row_date[:10])

            raw_code = str(row.sku_code or "").strip()
            canonical_sku = sku_aliases.get(raw_code) or material_to_sku.get(raw_code)
            if not canonical_sku:
                canonical_sku = raw_code if raw_code else None
            if not canonical_sku:
                continue

            revenue = float(row.revenue or 0.0)
            sale_id = int(row.sale_id or 0)
            is_cancelled = bool(row.is_cancelled)

            # Safety stats window (wider date range)
            safety_stats_raw[canonical_sku]["gross_orders"].add(sale_id)
            safety_stats_raw[canonical_sku]["gross_revenue"] += revenue
            if is_cancelled:
                safety_stats_raw[canonical_sku]["cancelled_orders"].add(sale_id)
                safety_stats_raw[canonical_sku]["cancelled_revenue"] += revenue

            # Sales map (restricted to start_date..end_date)
            if row_date < start_date or row_date > end_date:
                continue

            key = (row_date, canonical_sku, SNAPSHOT_CHANNEL)
            sales_map[key]["gross_orders"].add(sale_id)
            sales_map[key]["gross_revenue"] += revenue
            if is_cancelled:
                sales_map[key]["cancelled_orders"].add(sale_id)
                sales_map[key]["cancelled_revenue"] += revenue
            else:
                sales_map[key]["valid_orders"].add(sale_id)
                sales_map[key]["valid_revenue"] += revenue

        # Build safety_stats dict from raw aggregation
        safety_stats: Dict[str, float] = {}
        for sku, vals in safety_stats_raw.items():
            gross_orders = len(vals["gross_orders"])
            cancelled_orders = len(vals["cancelled_orders"])
            gross_rev = float(vals["gross_revenue"] or 0.0)
            cancelled_rev = float(vals["cancelled_revenue"] or 0.0)
            order_rate = (cancelled_orders / gross_orders * 100.0) if gross_orders > 0 else 0.0
            rev_rate = (cancelled_rev / gross_rev * 100.0) if gross_rev > 0 else 0.0
            safety_stats[sku] = round(max(order_rate, rev_rate), 2)

        tracked_skus = set(k[1] for k in sales_map.keys()) | set(k[1] for k in spend_map.keys())

        safety_profile_map = AdsSnapshotService._load_safety_profiles(
            session=session,
            company_id=company_id,
            skus=tracked_skus,
        )

        today = date.today()
        now = utcnow()
        snapshot_keys = sorted(set(spend_map.keys()) | set(sales_map.keys()), key=lambda item: (item[0], item[1], item[2]))

        existing_query = select(AdsDailySnapshot).where(
            AdsDailySnapshot.company_id == company_id,
            AdsDailySnapshot.snapshot_date >= start_date,
            AdsDailySnapshot.snapshot_date <= end_date,
        )
        if sku_filter:
            existing_query = existing_query.where(AdsDailySnapshot.product_sku == sku_filter)
        existing_records = session.execute(existing_query).scalars().all()
        existing_map = {
            (row.snapshot_date, row.product_sku, row.channel): row
            for row in existing_records
        }

        results: List[AdsDailySnapshot] = []
        for snapshot_date, sku, snapshot_channel in snapshot_keys:
            if channel_filter and snapshot_channel != channel_filter:
                continue

            spend_data = spend_map.get(
                (snapshot_date, sku, snapshot_channel),
                {"budget_amount": 0.0, "spent_amount": 0.0, "gross_orders_with_ads": 0, "marketplace": None},
            )
            sales_data = sales_map.get(
                (snapshot_date, sku, snapshot_channel),
                {
                    "gross_orders": set(),
                    "valid_orders": set(),
                    "cancelled_orders": set(),
                    "gross_revenue": 0.0,
                    "valid_revenue": 0.0,
                    "cancelled_revenue": 0.0,
                },
            )

            gross_orders = len(sales_data["gross_orders"])
            valid_orders = len(sales_data["valid_orders"])
            cancelled_orders = len(sales_data["cancelled_orders"])
            gross_orders_with_ads = int(spend_data["gross_orders_with_ads"] or 0)
            valid_orders_with_ads = min(gross_orders_with_ads, valid_orders)
            spent_amount = float(spend_data["spent_amount"] or 0.0)
            gross_revenue = round(float(sales_data["gross_revenue"] or 0.0), 2)
            valid_revenue = round(float(sales_data["valid_revenue"] or 0.0), 2)
            cancelled_revenue = round(float(sales_data["cancelled_revenue"] or 0.0), 2)
            gross_ads_revenue = AdsSnapshotService._estimate_ads_revenue(
                total_revenue=gross_revenue,
                total_orders=gross_orders,
                orders_with_ads=gross_orders_with_ads,
            )
            valid_ads_revenue = AdsSnapshotService._estimate_ads_revenue(
                total_revenue=valid_revenue,
                total_orders=valid_orders,
                orders_with_ads=valid_orders_with_ads,
            )

            safety_buffer = safety_profile_map.get(sku)
            if safety_buffer is None:
                safety_buffer = safety_stats.get(sku, 0.0)

            # ACOS uses attributed ads revenue; TACOS uses total revenue.
            acos_gross = AdsSnapshotService._safe_percent(spent_amount, gross_ads_revenue)
            acos_valid = AdsSnapshotService._safe_percent(spent_amount, valid_ads_revenue)
            tacos_gross = AdsSnapshotService._safe_percent(spent_amount, gross_revenue)
            tacos_valid = AdsSnapshotService._safe_percent(spent_amount, valid_revenue)
            acos_adjusted = round((acos_valid or 0.0) + safety_buffer, 2) if valid_ads_revenue > 0 else None
            tacos_adjusted = round((tacos_valid or 0.0) + safety_buffer, 2) if valid_revenue > 0 else None
            snapshot_status = "partial" if snapshot_date >= today else "reprocessed"

            instance = existing_map.get((snapshot_date, sku, snapshot_channel))
            if instance is None:
                instance = AdsDailySnapshot(
                    company_id=company_id,
                    snapshot_date=snapshot_date,
                    product_sku=sku,
                    channel=snapshot_channel,
                    created_at=now,
                )

            instance.marketplace = spend_data["marketplace"]
            instance.budget_amount = round(float(spend_data["budget_amount"] or 0.0), 2)
            instance.spent_amount = round(spent_amount, 2)
            instance.gross_orders = gross_orders
            instance.gross_orders_with_ads = gross_orders_with_ads
            instance.gross_revenue = gross_revenue
            instance.valid_orders = valid_orders
            instance.valid_orders_with_ads = valid_orders_with_ads
            instance.valid_revenue = valid_revenue
            instance.cancelled_orders = cancelled_orders
            instance.cancelled_revenue = cancelled_revenue
            instance.acos_gross = acos_gross
            instance.acos_valid = acos_valid
            instance.tacos_gross = tacos_gross
            instance.tacos_valid = tacos_valid
            instance.safety_buffer_percent = round(safety_buffer, 2)
            instance.acos_adjusted = acos_adjusted
            instance.tacos_adjusted = tacos_adjusted
            instance.status = snapshot_status
            instance.calc_version = 1
            instance.last_reprocessed_at = now
            instance.updated_at = now

            session.add(instance)
            results.append(instance)

        session.flush()
        if commit:
            session.commit()
            for record in results:
                session.refresh(record)

        return results

    @staticmethod
    def _load_sku_aliases(session: Session, company_id: int) -> Tuple[Dict[str, str], Dict[str, str]]:
        inventory_rows = session.execute(
            select(func.trim(Inventory.sku), Inventory.material_id).where(Inventory.company_id == company_id)
        ).all()

        sku_aliases: Dict[str, str] = {}
        material_to_sku: Dict[str, str] = {}
        for sku, material_id in inventory_rows:
            clean_sku = (sku or "").strip()
            if not clean_sku:
                continue
            sku_aliases[clean_sku] = clean_sku
            if material_id is not None:
                material_to_sku[str(material_id).strip()] = clean_sku

        return sku_aliases, material_to_sku

    @staticmethod
    def _load_safety_profiles(
        session: Session,
        company_id: int,
        skus: Iterable[str],
    ) -> Dict[str, float]:
        clean_skus = [sku for sku in sorted(set(skus)) if sku]
        if not clean_skus:
            return {}

        rows = session.execute(
            select(AdsSafetyProfile).where(
                AdsSafetyProfile.company_id == company_id,
                AdsSafetyProfile.window_days == DEFAULT_SAFETY_WINDOW_DAYS,
                AdsSafetyProfile.product_sku.in_(clean_skus),
            )
        ).scalars().all()

        return {
            row.product_sku: float(row.suggested_buffer_percent or 0.0)
            for row in rows
        }

    @staticmethod
    def _build_safety_stats(
        sales: List[Sale],
        material_to_sku: Dict[str, str],
        sku_aliases: Dict[str, str],
        sku_filter: Optional[str],
        end_date: date,
        window_days: int,
        sale_items_map: Optional[Dict[int, List[object]]] = None,
    ) -> Dict[str, float]:
        start_window = end_date - timedelta(days=max(window_days - 1, 0))
        stats: Dict[str, Dict[str, float | set[int]]] = defaultdict(
            lambda: {
                "gross_orders": set(),
                "cancelled_orders": set(),
                "gross_revenue": 0.0,
                "cancelled_revenue": 0.0,
            }
        )

        for sale in sales:
            sale_date = sale.issue_date.date() if isinstance(sale.issue_date, datetime) else sale.issue_date
            if sale_date < start_window:
                continue

            is_cancelled = AdsSnapshotService._is_cancelled_status(sale.status)
            sale_items = (
                AnalyticsService._resolve_sale_items(sale, sale_items_map)
                if sale_items_map is not None
                else AnalyticsService._parse_sale_items(sale)
            )
            seen_skus = set()
            for item in sale_items:
                canonical_sku = AdsSnapshotService._extract_canonical_sku(
                    item=item,
                    sku_aliases=sku_aliases,
                    material_to_sku=material_to_sku,
                )
                if not canonical_sku:
                    continue
                if sku_filter and canonical_sku != sku_filter:
                    continue
                if canonical_sku in seen_skus:
                    continue

                seen_skus.add(canonical_sku)
                revenue = AdsSnapshotService._item_revenue(item)
                stats[canonical_sku]["gross_orders"].add(int(sale.id or 0))
                stats[canonical_sku]["gross_revenue"] += revenue
                if is_cancelled:
                    stats[canonical_sku]["cancelled_orders"].add(int(sale.id or 0))
                    stats[canonical_sku]["cancelled_revenue"] += revenue

        safety: Dict[str, float] = {}
        for sku, values in stats.items():
            gross_orders = len(values["gross_orders"])
            cancelled_orders = len(values["cancelled_orders"])
            gross_revenue = float(values["gross_revenue"] or 0.0)
            cancelled_revenue = float(values["cancelled_revenue"] or 0.0)

            order_rate = (cancelled_orders / gross_orders * 100.0) if gross_orders > 0 else 0.0
            revenue_rate = (cancelled_revenue / gross_revenue * 100.0) if gross_revenue > 0 else 0.0
            safety[sku] = round(max(order_rate, revenue_rate), 2)

        return safety

    @staticmethod
    def _extract_canonical_sku(
        item: dict,
        sku_aliases: Dict[str, str],
        material_to_sku: Dict[str, str],
    ) -> Optional[str]:
        raw_code = item.get("code")
        if raw_code is None:
            return None

        code = str(raw_code).strip()
        if not code:
            return None
        if code in sku_aliases:
            return sku_aliases[code]
        return material_to_sku.get(code)

    @staticmethod
    def _item_revenue(item: dict) -> float:
        total = float(item.get("total") or 0.0)
        if total:
            return total
        price = float(item.get("price") or 0.0)
        quantity = float(item.get("quantity") or 0.0)
        return price * quantity

    @staticmethod
    def _is_cancelled_status(status: Optional[str]) -> bool:
        normalized = str(status or "").strip().lower()
        if not normalized:
            return False
        return any(token in normalized for token in _CANCELLED_STATUS_TOKENS)

    @staticmethod
    def _safe_percent(numerator: float, denominator: float) -> Optional[float]:
        if denominator <= 0:
            return None
        return round((numerator / denominator) * 100.0, 2)
