"""Decision Invalidator for Operational Workflow (L1-05).
======================================================

Deterministic invalidation of downstream decisions, recommendations, and
forecasts when upstream inventory availability or logistics timelines change.
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional, Sequence

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.workflow.models import DecisionInvalidation


class DecisionInvalidator:
    """Invalidates and audits downstream recommendations affected by operational incidents."""

    @staticmethod
    async def invalidate_for_case(
        db: AsyncSession,
        company_id: int,
        cause_case_id: str,
        affected_skus: Sequence[str],
        reason: str,
        decision_types: Optional[Sequence[str]] = None,
    ) -> list[DecisionInvalidation]:
        """Record invalidations for all affected SKUs under a common cause."""
        if not affected_skus:
            return []

        types_to_invalidate = decision_types or [
            "forecasting_recommendation",
            "ads_budget_allocation",
            "purchase_reorder_suggestion",
        ]

        records: list[DecisionInvalidation] = []
        now = utcnow()

        for sku in affected_skus:
            clean_sku = str(sku).strip()
            if not clean_sku:
                continue
            for dec_type in types_to_invalidate:
                invalidation = DecisionInvalidation(
                    company_id=company_id,
                    decision_type=dec_type,
                    sku=clean_sku,
                    cause_case_id=cause_case_id,
                    invalidation_reason=reason,
                    invalidated_at=now,
                    created_at=now,
                )
                db.add(invalidation)
                records.append(invalidation)

        await db.flush()
        return records

    @staticmethod
    async def list_invalidations_for_sku(
        db: AsyncSession,
        company_id: int,
        sku: str,
    ) -> list[DecisionInvalidation]:
        """Fetch all invalidation history for a given SKU within the company."""
        stmt = (
            select(DecisionInvalidation)
            .where(
                DecisionInvalidation.company_id == company_id,
                DecisionInvalidation.sku == sku.strip(),
            )
            .order_by(DecisionInvalidation.invalidated_at.desc())
        )
        result = await db.execute(stmt)
        return list(result.scalars().all())

    @staticmethod
    async def is_sku_invalidated_since(
        db: AsyncSession,
        company_id: int,
        sku: str,
        since: datetime,
    ) -> bool:
        """Check whether any decision for this SKU has been invalidated after `since`."""
        stmt = (
            select(DecisionInvalidation)
            .where(
                DecisionInvalidation.company_id == company_id,
                DecisionInvalidation.sku == sku.strip(),
                DecisionInvalidation.invalidated_at >= since,
            )
            .limit(1)
        )
        result = await db.execute(stmt)
        return result.scalars().first() is not None