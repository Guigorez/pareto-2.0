"""Shared authorization helpers for financial write operations."""

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.capability_guard import require_capability


async def require_finance_capability(
    request: Request,
    session: AsyncSession,
    capability: str,
) -> dict:
    """Require a financial capability at the API boundary.

    The helper deliberately receives the request and tenant session so every
    financial submodule resolves the same authenticated actor and effective
    organization grants.  Company grants and grants attached to any active
    team are accepted because financial records do not yet store an owning
    team. Legacy administrator roles remain compatible while normal users must
    have an explicit capability grant.
    """

    return await require_capability(
        request,
        session,
        capability,
        allow_any_active_team=True,
    )
