"""Shared authorization and operation lookup helpers for purchase operation routers."""

from __future__ import annotations

import logging

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.purchase.models import ImportOperation

logger = logging.getLogger(__name__)


async def require_company_operation(
    db: AsyncSession,
    operation_id: int,
    company_id: int,
    *,
    not_found_detail: str = "Operation not found",
) -> ImportOperation:
    result = await db.execute(
        select(ImportOperation).where(
            ImportOperation.id == operation_id,
            ImportOperation.company_id == company_id,
        )
    )
    operation = result.scalars().first()
    if not operation:
        raise HTTPException(status_code=404, detail=not_found_detail)
    return operation


async def get_company_user_ids(db: AsyncSession, company_id: int) -> set[str]:
    """Return the set of user IDs that belong to the given company directly or via team."""
    try:
        query = text("""
            SELECT uc.user_id FROM user_companies uc WHERE uc.company_id = :company_id
            UNION
            SELECT tm.user_id FROM team_members tm
            JOIN team_companies tc ON tc.team_id = tm.team_id
            WHERE tc.company_id = :company_id
        """)
        result = await db.execute(query, {"company_id": company_id})
        return {str(row[0]) for row in result.fetchall() if row[0]}
    except Exception as exc:
        logger.warning(f"Error querying company user IDs: {exc}")
        return set()
