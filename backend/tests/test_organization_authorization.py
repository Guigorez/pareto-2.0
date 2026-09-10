from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlmodel import SQLModel
from fastapi import HTTPException

from app.core.company import Company
from app.core.dependencies import RequirePermission
from app.core.permissions import PermissionsRegistry
from app.modules.auth.models import Team, TeamCompany, TeamMember
from app.modules.organization.authorization import CapabilityGrant, EffectiveAccess, combine_grants
from app.modules.organization.access_service import resolve_effective_access
from app.modules.organization.models import (
    AccessCapability,
    AccessRole,
    AccessRoleCapability,
    CoverageAssignment,
    CoveragePlan,
    OperationalResponsibility,
    OrganizationAuditEvent,
    OrganizationFunction,
    OrganizationTeamMembership,
    ResponsibilityCapability,
    UserAccessRoleAssignment,
    UserFunctionAssignment,
    UserResponsibilityAssignment,
)


NOW = datetime(2026, 8, 29, 12, tzinfo=timezone.utc)


def test_legacy_permission_alias_keeps_canonical_guard_compatible():
    guard = RequirePermission(PermissionsRegistry.PAGE_TASKS.value, "can_view")

    assert guard({
        "permissions": [{"resource": "Geral / Trabalho", "can_view": True}],
    })["permissions"]

    with pytest.raises(HTTPException) as error:
        guard({
            "permissions": [{"resource": "Geral / Trabalho", "can_view": False}],
        })
    assert error.value.status_code == 403


def test_observability_permission_requires_explicit_grant():
    guard = RequirePermission(
        PermissionsRegistry.PAGE_SYSTEM_OBSERVABILITY.value,
        "can_view",
    )

    # Concessão explícita de Observabilidade é aceita
    assert guard({
        "permissions": [{"resource": "Sistema / Observabilidade", "can_view": True}],
    })["permissions"]

    # Auditoria legada sozinha não concede mais acesso automático a Observabilidade
    with pytest.raises(HTTPException) as error:
        guard({
            "permissions": [{"resource": "Sistema / Auditoria", "can_view": True}],
        })
    assert error.value.status_code == 403


def test_company_grant_covers_team_and_own_resources():
    access = EffectiveAccess(
        "user-1",
        1,
        [CapabilityGrant("tasks.view", scope="company", source_type="role", source_name="Gerência")],
        evaluated_at=NOW,
    )

    assert access.allows("tasks.view", target_scope="company")
    assert access.allows("tasks.view", target_scope="team", target_team_id="finance")
    assert access.allows("tasks.view", target_scope="own", target_owner_id="user-1")


def test_team_grant_is_limited_to_the_assigned_team():
    access = EffectiveAccess(
        "user-1",
        1,
        [CapabilityGrant("tasks.edit", scope="team", team_id="finance", source_type="responsibility")],
        team_ids=["finance"],
        evaluated_at=NOW,
    )

    assert access.allows("tasks.edit", target_scope="team", target_team_id="finance")
    assert not access.allows("tasks.edit", target_scope="team", target_team_id="marketing")
    assert not access.allows("tasks.edit", target_scope="company")


def test_own_grant_requires_the_authenticated_owner():
    access = EffectiveAccess(
        "user-1",
        1,
        [CapabilityGrant("tasks.edit", scope="own", source_type="responsibility")],
        evaluated_at=NOW,
    )

    assert access.allows("tasks.edit", target_scope="own", target_owner_id="user-1")
    assert not access.allows("tasks.edit", target_scope="own", target_owner_id="user-2")
    assert not access.allows("tasks.edit", target_scope="team", target_team_id="finance")


def test_expired_temporary_grant_is_not_active():
    access = EffectiveAccess(
        "user-2",
        1,
        [
            CapabilityGrant(
                "purchase.approve",
                scope="team",
                team_id="procurement",
                source_type="coverage",
                ends_at=NOW,
            )
        ],
        evaluated_at=NOW,
    )

    assert not access.allows("purchase.approve", target_scope="team", target_team_id="procurement")


def test_future_grant_is_not_active_until_its_start():
    access = EffectiveAccess(
        "user-2",
        1,
        [
            CapabilityGrant(
                "purchase.approve",
                scope="team",
                team_id="procurement",
                source_type="coverage",
                starts_at=NOW + timedelta(hours=1),
            )
        ],
        evaluated_at=NOW,
    )

    assert not access.allows("purchase.approve", target_scope="team", target_team_id="procurement")


def test_explanation_prefers_the_narrowest_matching_source():
    access = EffectiveAccess(
        "user-1",
        1,
        [
            CapabilityGrant("tasks.view", scope="company", source_type="role", source_name="Gerência"),
            CapabilityGrant("tasks.view", scope="team", team_id="finance", source_type="responsibility", source_name="Financeiro"),
        ],
        evaluated_at=NOW,
    )

    explanation = access.explain("tasks.view", target_scope="team", target_team_id="finance")
    assert explanation is not None
    assert explanation["source_name"] == "Financeiro"


def test_combine_grants_removes_exact_duplicates_only():
    grant = CapabilityGrant("tasks.view", source_type="role", source_id="1")
    other = CapabilityGrant("tasks.view", source_type="coverage", source_id="2")
    assert combine_grants([grant], [grant, other]) == (grant, other)


def test_invalid_scope_is_rejected():
    with pytest.raises(ValueError):
        CapabilityGrant("tasks.view", scope="department")


@pytest.mark.asyncio
async def test_database_resolver_combines_role_and_active_coverage_grants():
    engine = create_async_engine("sqlite+aiosqlite://", connect_args={"check_same_thread": False})
    organization_tables = [
        Company.__table__,
        Team.__table__,
        TeamMember.__table__,
        TeamCompany.__table__,
        OrganizationFunction.__table__,
        AccessCapability.__table__,
        AccessRole.__table__,
        AccessRoleCapability.__table__,
        OrganizationTeamMembership.__table__,
        UserFunctionAssignment.__table__,
        OperationalResponsibility.__table__,
        ResponsibilityCapability.__table__,
        UserAccessRoleAssignment.__table__,
        UserResponsibilityAssignment.__table__,
        CoveragePlan.__table__,
        CoverageAssignment.__table__,
        OrganizationAuditEvent.__table__,
    ]
    async with engine.begin() as connection:
        await connection.run_sync(
            lambda sync_connection: SQLModel.metadata.create_all(
                sync_connection,
                tables=organization_tables,
            )
        )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with sessions() as db:
        company = Company(
            slug="organization-test",
            name="Organization Test",
            erp_server="server",
            erp_database="database",
            erp_user="user",
            erp_password="password",
            schema_name="public",
        )
        team = Team(name="Procurement")
        db.add_all([company, team])
        await db.flush()
        db.add_all([
            TeamCompany(team_id=team.id, company_id=company.id),
            TeamMember(team_id=team.id, user_id="user-1"),
            OrganizationTeamMembership(
                company_id=company.id,
                team_id=team.id,
                user_id="user-1",
                authority_level="supervision",
            ),
        ])

        view_capability = AccessCapability(
            key="tasks.view",
            resource="tasks",
            action="view",
        )
        approve_capability = AccessCapability(
            key="purchase.approve",
            resource="purchase",
            action="approve",
        )
        role = AccessRole(
            company_id=company.id,
            slug="manager",
            name="Gerência",
            default_scope="company",
        )
        responsibility = OperationalResponsibility(
            company_id=company.id,
            team_id=team.id,
            slug="purchase-approval",
            name="Aprovar compras",
            default_scope="team",
        )
        db.add_all([view_capability, approve_capability, role, responsibility])
        await db.flush()
        db.add_all([
            AccessRoleCapability(role_id=role.id, capability_id=view_capability.id),
            ResponsibilityCapability(
                responsibility_id=responsibility.id,
                capability_id=approve_capability.id,
            ),
            UserAccessRoleAssignment(
                company_id=company.id,
                user_id="user-1",
                role_id=role.id,
            ),
            UserResponsibilityAssignment(
                company_id=company.id,
                user_id="user-absent",
                responsibility_id=responsibility.id,
            ),
        ])

        plan = CoveragePlan(
            company_id=company.id,
            absent_user_id="user-absent",
            starts_at=NOW - timedelta(hours=1),
            ends_at=NOW + timedelta(hours=1),
            status="active",
            created_by="admin",
        )
        db.add(plan)
        await db.flush()
        db.add(
            CoverageAssignment(
                coverage_plan_id=plan.id,
                responsibility_id=responsibility.id,
                source_user_id="user-absent",
                target_user_id="user-1",
                mode="replace",
            )
        )
        await db.commit()

        access = await resolve_effective_access(
            db,
            company_id=company.id,
            user_id="user-1",
            at=NOW,
        )

        assert access.allows("tasks.view", target_scope="company")
        assert str(team.id) in access.team_ids
        assert access.allows("tasks.assign", target_scope="team", target_team_id=str(team.id))
        assert not access.allows("tasks.assign", target_scope="company")
        assert access.allows("tasks.create", target_scope="team", target_team_id=str(team.id))
        assert access.allows("tasks.edit", target_scope="team", target_team_id=str(team.id))
        assert access.allows("tasks.approve", target_scope="team", target_team_id=str(team.id))
        assert not access.allows("tasks.approve", target_scope="company")
        assert access.allows("purchase.approve", target_scope="team", target_team_id=str(team.id))
        assert access.explain("purchase.approve", target_scope="team", target_team_id=str(team.id))["source_type"] == "coverage"

        legacy_admin_access = await resolve_effective_access(
            db,
            company_id=company.id,
            user_id="legacy-admin",
            at=NOW,
            legacy_is_admin=True,
        )
        assert legacy_admin_access.allows("tasks.view", target_scope="company")
        assert legacy_admin_access.explain("tasks.view", target_scope="company")["source_type"] == "legacy_admin"

        absent_access = await resolve_effective_access(
            db,
            company_id=company.id,
            user_id="user-absent",
            at=NOW,
        )
        assert not absent_access.allows(
            "purchase.approve",
            target_scope="team",
            target_team_id=str(team.id),
        )

    await engine.dispose()
