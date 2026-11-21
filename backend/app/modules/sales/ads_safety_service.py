from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
import logging
from typing import Dict, List, Optional

from sqlmodel import Session, select

from app.core.time import utcnow
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.ads_snapshot_service import (
    DEFAULT_SAFETY_WINDOW_DAYS,
    SNAPSHOT_CHANNEL,
    AdsSnapshotService,
)
from app.modules.sales.models import AdsSafetyProfile, Sale

logger = logging.getLogger(__name__)


class AdsSafetyService:
    @staticmethod
    def list_profiles(
        session: Session,
        company_id: int,
        window_days: int = DEFAULT_SAFETY_WINDOW_DAYS,
        product_sku: Optional[str] = None,
        channel: Optional[str] = None,
    ) -> List[AdsSafetyProfile]:
        try:
            query = select(AdsSafetyProfile).where(
                AdsSafetyProfile.company_id == company_id,
                AdsSafetyProfile.window_days == window_days,
            )
            if product_sku:
                query = query.where(AdsSafetyProfile.product_sku == product_sku.strip())
            if channel:
                query = query.where(AdsSafetyProfile.channel == channel.upper())

            return session.execute(
                query.order_by(AdsSafetyProfile.suggested_buffer_percent.desc(), AdsSafetyProfile.product_sku)
            ).scalars().all()
        except Exception:
            session.rollback()
            logger.exception(
                "Failed to list ADS safety profiles for company_id=%s, window_days=%s",
                company_id,
                window_days,
            )
            return []

    @staticmethod
    def rebuild_profiles(
        session: Session,
        company_id: int,
        end_date: date,
        window_days: int = DEFAULT_SAFETY_WINDOW_DAYS,
        product_sku: Optional[str] = None,
        channel: Optional[str] = None,
        commit: bool = True,
    ) -> List[AdsSafetyProfile]:
        sku_filter = product_sku.strip() if product_sku else None
        channel_name = channel.upper() if channel else SNAPSHOT_CHANNEL
        start_date = end_date - timedelta(days=max(window_days - 1, 0))

        sku_aliases, material_to_sku = AdsSnapshotService._load_sku_aliases(session, company_id)
        sales = session.execute(
            select(Sale).where(
                Sale.company_id == company_id,
                Sale.issue_date >= start_date,
                Sale.issue_date <= end_date,
            )
        ).scalars().all()
        sale_items_map = AnalyticsService._get_sale_items_map(
            session, [s.id for s in sales if s.id is not None], company_id
        )

        stats: Dict[str, Dict[str, float | set[int]]] = defaultdict(
            lambda: {
                "gross_orders": set(),
                "cancelled_orders": set(),
                "gross_revenue": 0.0,
                "cancelled_revenue": 0.0,
            }
        )

        for sale in sales:
            is_cancelled = AdsSnapshotService._is_cancelled_status(sale.status)
            items = AnalyticsService._resolve_sale_items(sale, sale_items_map)
            seen_skus = set()

            for item in items:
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

        existing_profiles = session.execute(
            select(AdsSafetyProfile).where(
                AdsSafetyProfile.company_id == company_id,
                AdsSafetyProfile.window_days == window_days,
            )
        ).scalars().all()
        existing_map = {
            (row.product_sku, row.channel, row.window_days): row
            for row in existing_profiles
        }

        now = utcnow()
        results: List[AdsSafetyProfile] = []

        for sku, values in stats.items():
            gross_orders = len(values["gross_orders"])
            cancelled_orders = len(values["cancelled_orders"])
            gross_revenue = float(values["gross_revenue"] or 0.0)
            cancelled_revenue = float(values["cancelled_revenue"] or 0.0)

            cancel_rate_orders = round((cancelled_orders / gross_orders * 100.0), 2) if gross_orders > 0 else 0.0
            cancel_rate_revenue = round((cancelled_revenue / gross_revenue * 100.0), 2) if gross_revenue > 0 else 0.0
            suggested_buffer = round(max(cancel_rate_orders, cancel_rate_revenue), 2)

            profile = existing_map.get((sku, channel_name, window_days))
            if profile is None:
                profile = AdsSafetyProfile(
                    company_id=company_id,
                    product_sku=sku,
                    channel=channel_name,
                    window_days=window_days,
                    created_at=now,
                )

            profile.cancel_rate_orders = cancel_rate_orders
            profile.cancel_rate_revenue = cancel_rate_revenue
            profile.suggested_buffer_percent = suggested_buffer
            profile.last_calculated_at = now
            profile.updated_at = now
            session.add(profile)
            results.append(profile)

        session.flush()
        if commit:
            session.commit()
            for record in results:
                session.refresh(record)

        return results
