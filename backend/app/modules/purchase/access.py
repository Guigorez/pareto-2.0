"""Authorization helpers for procurement and import operations."""

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.capability_guard import require_capability


async def require_procurement_capability(
    request: Request,
    session: AsyncSession,
    capability: str,
) -> dict:
    """Require a procurement capability for the current company/team.

    Legacy procurement records are company-owned today, so a grant attached
    to any active team of the actor is accepted until records gain an owning
    team column.
    """

    return await require_capability(
        request,
        session,
        capability,
        allow_any_active_team=True,
    )
