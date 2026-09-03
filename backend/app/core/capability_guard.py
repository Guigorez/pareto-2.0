"""Reusable API boundary for the organization capability model."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session, select
from sqlalchemy import or_

from app.core.dependencies import get_current_user, resolve_task_actor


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


def require_capability_sync(
    request: Request,
    session: Session,
    capability: str,
    *,
    target_scope: str = "company",
    target_team_id: Optional[str] = None,
    target_owner_id: Optional[str] = None,
    allow_any_active_team: bool = False,
) -> dict:
    """Synchronous counterpart for legacy SQLModel routes.

    The sync routers cannot await ``resolve_task_actor``. This keeps their
    decision on the same organization tables (roles, responsibilities and
    memberships) until those endpoints are migrated to async sessions.
    """

    user = get_current_user(request)
    company = getattr(request.state, "company", None)
    if not company or not company.get("id"):
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")

    actor_id = str(user.get("id") or "")
    if not actor_id:
        raise HTTPException(status_code=401, detail="Identidade do usuário não fornecida.")

    role_name = str(user.get("role") or "").strip().lower()
    if not role_name and user.get("role_id"):
        from app.modules.auth.models import Role

        role = session.get(Role, user["role_id"])
        role_name = str(role.name if role else "").strip().lower()
    if user.get("is_superuser"):
        return {"id": actor_id, "role": role_name or "admin"}

    # A legacy database role named Administrator is not enough to bypass the
    # organization resolver.  Keep the normalized label for diagnostics, but
    # treat it as a regular user until an explicit admin identity is resolved.
    if role_name in {"admin", "administrator", "administrador"}:
        role_name = "user"

    from app.modules.auth.models import TeamCompany, TeamMember
    from app.modules.organization.models import (
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserAccessRoleAssignment,
        UserResponsibilityAssignment,
    )

    company_id = int(company["id"])
    moment = datetime.now(timezone.utc)

    def active_window(model):
        return (
            model.is_active.is_(True),
            or_(model.starts_at.is_(None), model.starts_at <= moment),
            or_(model.ends_at.is_(None), model.ends_at > moment),
        )

    team_ids = {
        str(team_id)
        for team_id in session.exec(
            select(OrganizationTeamMembership.team_id).where(
                OrganizationTeamMembership.company_id == company_id,
                OrganizationTeamMembership.user_id == actor_id,
                *active_window(OrganizationTeamMembership),
            )
        ).all()
    }
    team_ids.update(
        str(team_id)
        for team_id in session.exec(
            select(TeamMember.team_id)
            .join(TeamCompany, TeamCompany.team_id == TeamMember.team_id)
            .where(
                TeamCompany.company_id == company_id,
                TeamMember.user_id == actor_id,
            )
        ).all()
    )

    role_grants = session.exec(
        select(AccessCapability.key, AccessRole.default_scope)
        .join(AccessRoleCapability, AccessRoleCapability.capability_id == AccessCapability.id)
        .join(AccessRole, AccessRole.id == AccessRoleCapability.role_id)
        .join(UserAccessRoleAssignment, UserAccessRoleAssignment.role_id == AccessRole.id)
        .where(
            AccessCapability.key == capability,
            AccessRole.company_id == company_id,
            UserAccessRoleAssignment.company_id == company_id,
            UserAccessRoleAssignment.user_id == actor_id,
            AccessRole.is_active.is_(True),
            *active_window(UserAccessRoleAssignment),
        )
    ).all()
    responsibility_grants = session.exec(
        select(
            AccessCapability.key,
            OperationalResponsibility.default_scope,
            OperationalResponsibility.team_id,
        )
        .join(ResponsibilityCapability, ResponsibilityCapability.capability_id == AccessCapability.id)
        .join(
            OperationalResponsibility,
            OperationalResponsibility.id == ResponsibilityCapability.responsibility_id,
        )
        .join(
            UserResponsibilityAssignment,
            UserResponsibilityAssignment.responsibility_id == OperationalResponsibility.id,
        )
        .where(
            AccessCapability.key == capability,
            OperationalResponsibility.company_id == company_id,
            OperationalResponsibility.is_active.is_(True),
            UserResponsibilityAssignment.company_id == company_id,
            UserResponsibilityAssignment.user_id == actor_id,
            *active_window(UserResponsibilityAssignment),
        )
    ).all()

    def matches(scope: str, team_id: Optional[str] = None) -> bool:
        if scope == "global" or scope == "company":
            return target_scope in {"company", "team", "own"}
        if scope == "team":
            return bool(
                target_team_id
                and team_id is not None
                and str(team_id) == str(target_team_id)
            )
        if scope == "own":
            return target_scope == "own" and target_owner_id is not None and str(target_owner_id) == actor_id
        return False

    allowed = any(matches(scope) for _, scope in role_grants)
    if not allowed:
        allowed = any(matches(scope, team_id) for _, scope, team_id in responsibility_grants)
    if not allowed and allow_any_active_team:
        team_scoped_grant = any(scope == "team" for _, scope in role_grants)
        team_scoped_grant = team_scoped_grant or any(
            scope == "team"
            and (team_id is None or str(team_id) in team_ids)
            for _, scope, team_id in responsibility_grants
        )
        allowed = team_scoped_grant and bool(team_ids)
    if allowed:
        return {"id": actor_id, "role": role_name or "user", "team_ids": sorted(team_ids)}
    raise HTTPException(status_code=403, detail=f"Permissão necessária: {capability}.")
