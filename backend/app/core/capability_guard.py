"""Reusable API boundary for the organization capability model."""

from typing import Optional

from fastapi import HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import resolve_task_actor


async def require_capability(
    request: Request,
    session: AsyncSession,
    capability: str,
    *,
    target_scope: str = "company",
    target_team_id: Optional[str] = None,
    target_owner_id: Optional[str] = None,
    allow_any_active_team: bool = False,
) -> dict:
    """Resolve the actor and require one effective capability.

    ``allow_any_active_team`` is useful for legacy company-owned records that
    have not gained an owning team column yet. It never grants access to a
    team outside the actor's resolved membership set.
    """

    state = getattr(request, "state", None)
    user = getattr(state, "user", None)
    company = getattr(state, "company", None)
    if user and user.get("is_superuser") and company and company.get("id") and user.get("id"):
        return {"id": str(user["id"]), "role": "admin", "is_superuser": True}

    actor = await resolve_task_actor(request, session)
    if actor["role"] in {"admin", "administrator", "administrador"}:
        return actor

    access = actor.get("organization_access")
    allowed = bool(
        access
        and access.allows(
            capability,
            target_scope=target_scope,
            target_team_id=target_team_id,
            target_owner_id=target_owner_id,
        )
    )
    if not allowed and access is not None and allow_any_active_team:
        allowed = any(
            access.allows(capability, target_scope="team", target_team_id=team_id)
            for team_id in access.team_ids
        )
    if allowed:
        return actor
    raise HTTPException(status_code=403, detail=f"Permissão necessária: {capability}.")
