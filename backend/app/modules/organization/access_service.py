"""Database-backed access resolution for the organization module."""

import os
from datetime import datetime
from typing import Optional

from sqlalchemy import or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.cache import TTLCache
from app.core.time import utcnow
from app.modules.auth.models import TeamCompany, TeamMember
from app.modules.organization.authorization import CapabilityGrant, EffectiveAccess, combine_grants
from app.modules.organization.models import (
    AccessCapability,
    AccessRole,
    AccessRoleCapability,
    CoverageAssignment,
    CoveragePlan,
    OperationalResponsibility,
    OrganizationTeamMembership,
    ResponsibilityCapability,
    UserAccessRoleAssignment,
    UserResponsibilityAssignment,
)


ACCESS_CACHE_TTL_SECONDS = 30.0
_access_cache: TTLCache[tuple[int, str], tuple[bool, EffectiveAccess]] = TTLCache(
    maxsize=2048, default_ttl=ACCESS_CACHE_TTL_SECONDS
)


def _access_cache_enabled() -> bool:
    """Bypass the cache in tests so unit tests never observe stale state."""
    if os.getenv("PYTEST_CURRENT_TEST"):
        return False
    try:
        from app.core.config import settings

        if str(settings.ENV).strip().lower() == "test":
            return False
    except Exception:
        pass
    return True


def invalidate_access_cache(company_id: int, user_id: Optional[str] = None) -> None:
    """Invalidate cached access for one user, or for every user in a company."""
    company_key = int(company_id)
    if user_id is not None:
        _access_cache.delete((company_key, str(user_id)))
        return
    _access_cache.clear(prefix=f"({company_key},")


def _active_window(model, moment: datetime):
    """Return the common active/date-window predicate for assignment rows."""

    return (
        model.is_active.is_(True),
        or_(model.starts_at.is_(None), model.starts_at <= moment),
        or_(model.ends_at.is_(None), model.ends_at > moment),
    )


async def resolve_effective_access(
    db: AsyncSession,
    *,
    company_id: int,
    user_id: str,
    at: Optional[datetime] = None,
    legacy_is_admin: bool = False,
) -> EffectiveAccess:
    """Resolve all active grants for one user at one instant.

    The query deliberately returns only capability metadata and provenance.
    Task/resource-specific authorization still happens by passing the target
    scope and identifiers to ``EffectiveAccess.allows``.
    """

    moment = at or utcnow()
    user_id = str(user_id)
    use_cache = at is None and _access_cache_enabled()
    cache_key = (int(company_id), user_id)
    if use_cache:
        cached = _access_cache.get(cache_key)
        if cached is not None and cached[0] == bool(legacy_is_admin):
            return cached[1]
    role_grants: list[CapabilityGrant] = []
    responsibility_grants: list[CapabilityGrant] = []
    coverage_grants: list[CapabilityGrant] = []

    replaced_responsibility_stmt = (
        select(CoverageAssignment.responsibility_id)
        .join(CoveragePlan, CoveragePlan.id == CoverageAssignment.coverage_plan_id)
        .where(
            CoveragePlan.company_id == company_id,
            CoveragePlan.absent_user_id == user_id,
            CoveragePlan.status == "active",
            CoverageAssignment.mode == "replace",
            CoveragePlan.starts_at <= moment,
            CoveragePlan.ends_at > moment,
        )
    )
    replaced_result = await db.execute(replaced_responsibility_stmt)
    replaced_responsibility_ids = {int(value) for value in replaced_result.scalars().all()}

    role_stmt = (
        select(UserAccessRoleAssignment, AccessRole, AccessCapability)
        .join(AccessRole, AccessRole.id == UserAccessRoleAssignment.role_id)
        .join(AccessRoleCapability, AccessRoleCapability.role_id == AccessRole.id)
        .join(AccessCapability, AccessCapability.id == AccessRoleCapability.capability_id)
        .where(
            UserAccessRoleAssignment.company_id == company_id,
            UserAccessRoleAssignment.user_id == user_id,
            AccessRole.company_id == company_id,
            AccessRole.is_active.is_(True),
            *_active_window(UserAccessRoleAssignment, moment),
        )
    )
    role_result = await db.execute(role_stmt)
    for assignment, role, capability in role_result.all():
        role_grants.append(
            CapabilityGrant(
                capability.key,
                scope=role.default_scope,
                source_type="access_role",
                source_id=str(role.id),
                source_name=role.name,
                starts_at=assignment.starts_at,
                ends_at=assignment.ends_at,
            )
        )

    responsibility_stmt = (
        select(UserResponsibilityAssignment, OperationalResponsibility, AccessCapability)
        .join(
            OperationalResponsibility,
            OperationalResponsibility.id == UserResponsibilityAssignment.responsibility_id,
        )
        .join(
            ResponsibilityCapability,
            ResponsibilityCapability.responsibility_id == OperationalResponsibility.id,
        )
        .join(AccessCapability, AccessCapability.id == ResponsibilityCapability.capability_id)
        .where(
            UserResponsibilityAssignment.company_id == company_id,
            UserResponsibilityAssignment.user_id == user_id,
            OperationalResponsibility.company_id == company_id,
            OperationalResponsibility.is_active.is_(True),
            *_active_window(UserResponsibilityAssignment, moment),
        )
    )
    if replaced_responsibility_ids:
        responsibility_stmt = responsibility_stmt.where(
            ~OperationalResponsibility.id.in_(replaced_responsibility_ids)
        )
    responsibility_result = await db.execute(responsibility_stmt)
    for assignment, responsibility, capability in responsibility_result.all():
        responsibility_grants.append(
            CapabilityGrant(
                capability.key,
                scope=responsibility.default_scope,
                source_type="responsibility",
                source_id=str(responsibility.id),
                source_name=responsibility.name,
                team_id=str(responsibility.team_id) if responsibility.team_id else None,
                starts_at=assignment.starts_at,
                ends_at=assignment.ends_at,
            )
        )

    coverage_stmt = (
        select(CoverageAssignment, CoveragePlan, OperationalResponsibility, AccessCapability)
        .join(CoveragePlan, CoveragePlan.id == CoverageAssignment.coverage_plan_id)
        .join(
            OperationalResponsibility,
            OperationalResponsibility.id == CoverageAssignment.responsibility_id,
        )
        .join(
            ResponsibilityCapability,
            ResponsibilityCapability.responsibility_id == OperationalResponsibility.id,
        )
        .join(AccessCapability, AccessCapability.id == ResponsibilityCapability.capability_id)
        .where(
            CoveragePlan.company_id == company_id,
            CoveragePlan.status == "active",
            CoverageAssignment.target_user_id == user_id,
            CoveragePlan.starts_at <= moment,
            CoveragePlan.ends_at > moment,
            OperationalResponsibility.is_active.is_(True),
        )
    )
    coverage_result = await db.execute(coverage_stmt)
    read_actions = {"view", "view_own", "view_team", "view_company"}
    for assignment, plan, responsibility, capability in coverage_result.all():
        if assignment.mode == "read_only" and capability.action not in read_actions:
            continue
        coverage_grants.append(
            CapabilityGrant(
                capability.key,
                scope=responsibility.default_scope,
                source_type="coverage",
                source_id=str(plan.id),
                source_name=responsibility.name,
                team_id=str(responsibility.team_id) if responsibility.team_id else None,
                starts_at=plan.starts_at,
                ends_at=plan.ends_at,
            )
        )

    team_stmt = select(
        OrganizationTeamMembership.team_id,
        OrganizationTeamMembership.authority_level,
        OrganizationTeamMembership.starts_at,
        OrganizationTeamMembership.ends_at,
    ).where(
        OrganizationTeamMembership.company_id == company_id,
        OrganizationTeamMembership.user_id == user_id,
        *_active_window(OrganizationTeamMembership, moment),
    )
    team_result = await db.execute(team_stmt)
    team_ids: set[str] = set()
    authority_grants: list[CapabilityGrant] = []
    for team_id, authority_level, starts_at, ends_at in team_result.all():
        team_key = str(team_id)
        team_ids.add(team_key)
        if authority_level in {"supervision", "management", "director"}:
            # Supervisors and managers need to open and maintain the work they
            # distribute. These grants remain team-scoped; they do not grant
            # access to other teams or to organization administration.
            for capability in ("tasks.create", "tasks.edit", "tasks.assign", "tasks.approve"):
                authority_grants.append(
                    CapabilityGrant(
                        capability,
                        scope="team",
                        source_type="team_authority",
                        source_id=team_key,
                        source_name=str(authority_level),
                        team_id=team_key,
                        starts_at=starts_at,
                        ends_at=ends_at,
                    )
                )

    # Keep the new resolver compatible with memberships created by the
    # existing Teams screen until every company is migrated to the richer
    # organization_team_memberships table.
    legacy_team_stmt = (
        select(TeamMember.team_id)
        .join(TeamCompany, TeamCompany.team_id == TeamMember.team_id)
        .where(
            TeamCompany.company_id == company_id,
            TeamMember.user_id == user_id,
        )
    )
    legacy_team_result = await db.execute(legacy_team_stmt)
    team_ids.update(str(team_id) for team_id in legacy_team_result.scalars().all())

    # A responsibility can grant access to a team even before the person is
    # copied into the legacy membership table. Keep the actor context aligned
    # with those explicit, tenant-scoped grants.
    for grant in (*responsibility_grants, *coverage_grants):
        if grant.team_id:
            team_ids.add(str(grant.team_id))

    if legacy_is_admin:
        # Administrators from the legacy RBAC remain administrators while the
        # new access roles are being populated. This keeps the rollout additive
        # and avoids locking out the existing system owner.
        capability_result = await db.execute(select(AccessCapability))
        role_grants.extend(
            CapabilityGrant(
                capability.key,
                scope="global",
                source_type="legacy_admin",
                source_id=user_id,
                source_name="Administrador legado",
            )
            for capability in capability_result.scalars().all()
        )

    access = EffectiveAccess(
        user_id,
        company_id,
        combine_grants(role_grants, responsibility_grants, coverage_grants, authority_grants),
        team_ids=sorted(team_ids),
        evaluated_at=moment,
    )
    if use_cache:
        _access_cache.set(
            cache_key,
            (bool(legacy_is_admin), access),
            ttl=ACCESS_CACHE_TTL_SECONDS,
        )
    return access
