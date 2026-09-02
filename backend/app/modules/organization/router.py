"""Administrative API for organization context and capability access."""

import json
from datetime import datetime, timezone
from typing import Iterable, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import delete, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.company import UserCompany
from app.core.database import get_db
from app.core.dependencies import RequirePermission, get_current_user
from app.core.permissions import PermissionsRegistry
from app.core.time import utcnow
from app.modules.audit.service import record_audit_event
from app.modules.audit.sanitizer import dumps_sanitized, sanitize_value
from app.modules.auth.models import Team, TeamCompany, TeamMember
from app.modules.organization.access_service import resolve_effective_access
from app.modules.organization.capabilities import is_capability_implemented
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
    UserAccessRoleAssignment,
    UserFunctionAssignment,
    UserResponsibilityAssignment,
)
from app.modules.organization.schemas import (
    AccessGrantResponse,
    AccessRoleCreate,
    AccessRoleResponse,
    AccessRoleUpdate,
    CapabilityResponse,
    CoverageAssignmentInput,
    CoverageCreate,
    CoverageResponse,
    EffectiveAccessResponse,
    FunctionAssignmentCreate,
    FunctionAssignmentResponse,
    OrganizationFunctionCreate,
    OrganizationFunctionResponse,
    OrganizationFunctionUpdate,
    OrganizationOverviewResponse,
    ResponsibilityAssignmentCreate,
    ResponsibilityAssignmentResponse,
    ResponsibilityCreate,
    ResponsibilityResponse,
    ResponsibilityUpdate,
    RoleAssignmentCreate,
    TeamMembershipCreate,
    TeamMembershipResponse,
)
from app.modules.tasks.models import TaskChecklistTemplate, TaskChecklistTemplateItem
from app.modules.tasks.schemas import (
    TaskChecklistTemplateItemInput,
    TaskChecklistTemplateResponse,
    TaskChecklistTemplateUpsert,
)


router = APIRouter()


def _company_id(request: Request) -> int:
    company = getattr(request.state, "company", None)
    if not company or not company.get("id"):
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    return int(company["id"])


def _naive_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def _normalize_ids(values: Iterable[int]) -> list[int]:
    return sorted({int(value) for value in values})


async def _assert_user_in_company(db: AsyncSession, *, company_id: int, user_id: str) -> None:
    """Keep assignments tenant-scoped even though Better Auth owns identities."""

    result = await db.execute(
        select(UserCompany.user_id).where(
            UserCompany.company_id == company_id,
            UserCompany.user_id == str(user_id),
        )
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Pessoa não encontrada nesta empresa.")


async def _assert_team_in_company(db: AsyncSession, *, company_id: int, team_id: Optional[int]) -> None:
    if team_id is None:
        return
    result = await db.execute(
        select(Team.id)
        .join(TeamCompany, TeamCompany.team_id == Team.id)
        .where(Team.id == team_id, TeamCompany.company_id == company_id)
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Equipe não encontrada nesta empresa.")


async def _is_legacy_admin(db: AsyncSession, *, company_id: int, user_id: str) -> bool:
    """Bridge the existing RBAC administrator into the new access resolver.

    The Better Auth user table is intentionally not mapped as a SQLModel entity
    in this module, so this compatibility check uses a small read-only query.
    It is removed once all administrators are represented by access roles.
    """

    result = await db.execute(
        text(
            """
            SELECT EXISTS (
                SELECT 1
                FROM "user" AS u
                LEFT JOIN roles AS r ON r.id = u.role_id
                JOIN user_companies AS uc
                  ON uc.user_id = u.id AND uc.company_id = :company_id
                WHERE u.id = :user_id
                  AND (
                    u.role_id = 1
                    OR lower(COALESCE(r.name, '')) IN ('admin', 'administrator', 'administrador')
                    OR lower(COALESCE(uc.role, '')) IN ('admin', 'administrator', 'administrador')
                  )
            )
            """
        ),
        {"company_id": company_id, "user_id": str(user_id)},
    )
    return bool(result.scalar())


async def _validate_capability_ids(db: AsyncSession, capability_ids: Iterable[int]) -> list[int]:
    normalized = _normalize_ids(capability_ids)
    if not normalized:
        return []
    result = await db.execute(
        select(AccessCapability.id, AccessCapability.key).where(
            AccessCapability.id.in_(normalized)
        )
    )
    rows = result.all()
    found = {int(capability_id) for capability_id, _ in rows}
    missing = [value for value in normalized if value not in found]
    if missing:
        raise HTTPException(status_code=400, detail=f"Capacidades inexistentes: {missing}")

    planned = [
        int(capability_id)
        for capability_id, key in rows
        if not is_capability_implemented(str(key))
    ]
    if planned:
        raise HTTPException(
            status_code=400,
            detail=(
                "Estas capacidades ainda estão em planejamento e não podem "
                f"ser atribuídas: {planned}"
            ),
        )
    return normalized


async def _write_audit(
    db: AsyncSession,
    *,
    company_id: int,
    actor_user_id: str,
    event_type: str,
    subject_user_id: Optional[str] = None,
    resource_type: Optional[str] = None,
    resource_id: Optional[str] = None,
    reason: Optional[str] = None,
    after_state: Optional[str] = None,
) -> None:
    try:
        decoded_after_state = json.loads(after_state) if after_state else None
    except (TypeError, json.JSONDecodeError):
        decoded_after_state = after_state

    db.add(
        OrganizationAuditEvent(
            company_id=company_id,
            actor_user_id=str(actor_user_id),
            subject_user_id=str(subject_user_id) if subject_user_id else None,
            event_type=event_type,
            resource_type=resource_type,
            resource_id=resource_id,
            reason=sanitize_value(reason),
            after_state=(
                dumps_sanitized(decoded_after_state)
                if decoded_after_state is not None
                else None
            ),
        )
    )

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="user",
        actor_id=actor_user_id,
        action=event_type if "." in event_type else f"organization.{event_type}",
        entity_type=resource_type or "organization",
        entity_id=resource_id,
        outcome="success",
        reason=reason,
        changes={"after": decoded_after_state} if decoded_after_state is not None else None,
        metadata={"subject_user_id": subject_user_id} if subject_user_id else None,
        source_client="web",
    )


async def _role_capability_ids(db: AsyncSession, role_id: int) -> list[int]:
    result = await db.execute(
        select(AccessRoleCapability.capability_id)
        .where(AccessRoleCapability.role_id == role_id)
        .order_by(AccessRoleCapability.capability_id)
    )
    return [int(value) for value in result.scalars().all()]


async def _responsibility_capability_ids(db: AsyncSession, responsibility_id: int) -> list[int]:
    from app.modules.organization.models import ResponsibilityCapability

    result = await db.execute(
        select(ResponsibilityCapability.capability_id)
        .where(ResponsibilityCapability.responsibility_id == responsibility_id)
        .order_by(ResponsibilityCapability.capability_id)
    )
    return [int(value) for value in result.scalars().all()]


async def _replace_role_capabilities(db: AsyncSession, role_id: int, capability_ids: Iterable[int]) -> None:
    await db.execute(delete(AccessRoleCapability).where(AccessRoleCapability.role_id == role_id))
    for capability_id in _normalize_ids(capability_ids):
        db.add(AccessRoleCapability(role_id=role_id, capability_id=capability_id))


async def _replace_responsibility_capabilities(
    db: AsyncSession,
    responsibility_id: int,
    capability_ids: Iterable[int],
) -> None:
    from app.modules.organization.models import ResponsibilityCapability

    await db.execute(
        delete(ResponsibilityCapability).where(
            ResponsibilityCapability.responsibility_id == responsibility_id
        )
    )
    for capability_id in _normalize_ids(capability_ids):
        db.add(
            ResponsibilityCapability(
                responsibility_id=responsibility_id,
                capability_id=capability_id,
            )
        )


@router.get("/capabilities", response_model=list[CapabilityResponse])
async def list_capabilities(
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    result = await db.execute(
        select(AccessCapability).order_by(
            AccessCapability.resource,
            AccessCapability.action,
        )
    )
    return [
        CapabilityResponse(
            id=capability.id,
            key=capability.key,
            resource=capability.resource,
            action=capability.action,
            description=capability.description,
            is_sensitive=capability.is_sensitive,
            implemented=is_capability_implemented(capability.key),
        )
        for capability in result.scalars().all()
    ]


@router.get("/overview", response_model=OrganizationOverviewResponse)
async def get_organization_overview(
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    """Return all active team memberships, function assignments, and responsibility assignments for the active company."""
    company_id = _company_id(request)

    teams_stmt = (
        select(OrganizationTeamMembership)
        .where(
            OrganizationTeamMembership.company_id == company_id,
            OrganizationTeamMembership.is_active.is_(True),
        )
        .order_by(OrganizationTeamMembership.created_at)
    )
    teams_result = await db.execute(teams_stmt)
    team_memberships = teams_result.scalars().all()

    functions_stmt = (
        select(UserFunctionAssignment)
        .where(
            UserFunctionAssignment.company_id == company_id,
            UserFunctionAssignment.is_active.is_(True),
        )
        .order_by(UserFunctionAssignment.created_at)
    )
    functions_result = await db.execute(functions_stmt)
    function_assignments = functions_result.scalars().all()

    resp_stmt = (
        select(UserResponsibilityAssignment)
        .where(
            UserResponsibilityAssignment.company_id == company_id,
            UserResponsibilityAssignment.is_active.is_(True),
        )
        .order_by(UserResponsibilityAssignment.created_at)
    )
    resp_result = await db.execute(resp_stmt)
    responsibility_assignments = resp_result.scalars().all()

    return {
        "team_memberships": team_memberships,
        "function_assignments": function_assignments,
        "responsibility_assignments": responsibility_assignments,
    }


@router.get("/functions", response_model=list[OrganizationFunctionResponse])
async def list_functions(
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    result = await db.execute(
        select(OrganizationFunction)
        .where(OrganizationFunction.company_id == _company_id(request))
        .order_by(OrganizationFunction.name)
    )
    return result.scalars().all()


@router.post("/functions", response_model=OrganizationFunctionResponse, status_code=status.HTTP_201_CREATED)
async def create_function(
    payload: OrganizationFunctionCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    function = OrganizationFunction(
        company_id=_company_id(request),
        slug=payload.slug,
        name=payload.name.strip(),
        description=payload.description,
    )
    db.add(function)
    try:
        await db.flush()
        await _write_audit(
            db,
            company_id=function.company_id,
            actor_user_id=actor["id"],
            event_type="organization_function_created",
            resource_type="organization_function",
            resource_id=str(function.id),
            after_state=payload.model_dump_json(),
        )
        await db.commit()
        await db.refresh(function)
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Já existe uma função com este identificador.") from exc
    return function


@router.put("/functions/{function_id}", response_model=OrganizationFunctionResponse)
async def update_function(
    function_id: int,
    payload: OrganizationFunctionUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    result = await db.execute(
        select(OrganizationFunction).where(
            OrganizationFunction.id == function_id,
            OrganizationFunction.company_id == company_id,
        )
    )
    function = result.scalar_one_or_none()
    if not function:
        raise HTTPException(status_code=404, detail="Função não encontrada.")
    for field in ("name", "description", "is_active"):
        value = getattr(payload, field)
        if value is not None:
            setattr(function, field, value.strip() if field == "name" else value)
    function.updated_at = utcnow()
    await _write_audit(
        db,
        company_id=company_id,
        actor_user_id=actor["id"],
        event_type="organization_function_updated",
        resource_type="organization_function",
        resource_id=str(function.id),
        after_state=payload.model_dump_json(exclude_none=True),
    )
    await db.commit()
    await db.refresh(function)
    return function


@router.get("/users/{user_id}/teams", response_model=list[TeamMembershipResponse])
async def list_user_team_memberships(
    user_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    company_id = _company_id(request)
    await _assert_user_in_company(db, company_id=company_id, user_id=user_id)
    result = await db.execute(
        select(OrganizationTeamMembership)
        .where(
            OrganizationTeamMembership.company_id == company_id,
            OrganizationTeamMembership.user_id == user_id,
            OrganizationTeamMembership.is_active.is_(True),
        )
        .order_by(OrganizationTeamMembership.created_at)
    )
    return result.scalars().all()


@router.post("/users/{user_id}/teams", response_model=TeamMembershipResponse, status_code=status.HTTP_201_CREATED)
async def assign_user_team(
    user_id: str,
    payload: TeamMembershipCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    await _assert_user_in_company(db, company_id=company_id, user_id=user_id)
    await _assert_team_in_company(db, company_id=company_id, team_id=payload.team_id)

    result = await db.execute(
        select(OrganizationTeamMembership).where(
            OrganizationTeamMembership.company_id == company_id,
            OrganizationTeamMembership.team_id == payload.team_id,
            OrganizationTeamMembership.user_id == user_id,
        )
    )
    membership = result.scalar_one_or_none()
    if membership:
        membership.membership_role = payload.membership_role.strip()
        membership.authority_level = payload.authority_level
        membership.is_active = True
        membership.starts_at = _naive_utc(payload.starts_at)
        membership.ends_at = _naive_utc(payload.ends_at)
        membership.updated_at = utcnow()
    else:
        membership = OrganizationTeamMembership(
            company_id=company_id,
            team_id=payload.team_id,
            user_id=user_id,
            membership_role=payload.membership_role.strip(),
            authority_level=payload.authority_level,
            starts_at=_naive_utc(payload.starts_at),
            ends_at=_naive_utc(payload.ends_at),
        )
        db.add(membership)

    # The old Teams screen and task policy still read team_members. Keep both
    # projections aligned until that legacy screen is retired.
    legacy_result = await db.execute(
        select(TeamMember).where(
            TeamMember.team_id == payload.team_id,
            TeamMember.user_id == user_id,
        )
    )
    if legacy_result.scalar_one_or_none() is None:
        db.add(TeamMember(team_id=payload.team_id, user_id=user_id))

    try:
        await db.flush()
        await _write_audit(
            db,
            company_id=company_id,
            actor_user_id=actor["id"],
            subject_user_id=user_id,
            event_type="organization_team_membership_assigned",
            resource_type="organization_team_membership",
            resource_id=str(membership.id),
            reason=payload.reason,
            after_state=payload.model_dump_json(exclude_none=True),
        )
        await db.commit()
        await db.refresh(membership)
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Este vínculo de equipe já existe.") from exc
    return membership


@router.delete("/users/{user_id}/teams/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_user_team(
    user_id: str,
    team_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    await _assert_user_in_company(db, company_id=company_id, user_id=user_id)
    await _assert_team_in_company(db, company_id=company_id, team_id=team_id)
    result = await db.execute(
        select(OrganizationTeamMembership).where(
            OrganizationTeamMembership.company_id == company_id,
            OrganizationTeamMembership.team_id == team_id,
            OrganizationTeamMembership.user_id == user_id,
            OrganizationTeamMembership.is_active.is_(True),
        )
    )
    membership = result.scalar_one_or_none()
    if membership is None:
        raise HTTPException(status_code=404, detail="Vínculo de equipe não encontrado.")

    membership.is_active = False
    membership.updated_at = utcnow()
    legacy_result = await db.execute(
        select(TeamMember).where(
            TeamMember.team_id == team_id,
            TeamMember.user_id == user_id,
        )
    )
    for legacy_membership in legacy_result.scalars().all():
        await db.delete(legacy_membership)
    await _write_audit(
        db,
        company_id=company_id,
        actor_user_id=actor["id"],
        subject_user_id=user_id,
        event_type="organization_team_membership_removed",
        resource_type="organization_team_membership",
        resource_id=str(membership.id),
    )
    await db.commit()
    return None


@router.get("/users/{user_id}/functions", response_model=list[FunctionAssignmentResponse])
async def list_user_functions(
    user_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    company_id = _company_id(request)
    await _assert_user_in_company(db, company_id=company_id, user_id=user_id)
    result = await db.execute(
        select(UserFunctionAssignment)
        .where(
            UserFunctionAssignment.company_id == company_id,
            UserFunctionAssignment.user_id == user_id,
            UserFunctionAssignment.is_active.is_(True),
        )
        .order_by(UserFunctionAssignment.is_primary.desc(), UserFunctionAssignment.created_at)
    )
    return result.scalars().all()


@router.post("/users/{user_id}/functions", response_model=FunctionAssignmentResponse, status_code=status.HTTP_201_CREATED)
async def assign_user_function(
    user_id: str,
    payload: FunctionAssignmentCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    await _assert_user_in_company(db, company_id=company_id, user_id=user_id)
    function_result = await db.execute(
        select(OrganizationFunction).where(
            OrganizationFunction.id == payload.function_id,
            OrganizationFunction.company_id == company_id,
            OrganizationFunction.is_active.is_(True),
        )
    )
    if not function_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Função não encontrada nesta empresa.")

    if payload.is_primary:
        await db.execute(
            update(UserFunctionAssignment)
            .where(
                UserFunctionAssignment.company_id == company_id,
                UserFunctionAssignment.user_id == user_id,
                UserFunctionAssignment.is_active.is_(True),
            )
            .values(is_primary=False, updated_at=utcnow())
        )

    assignment = UserFunctionAssignment(
        company_id=company_id,
        user_id=user_id,
        function_id=payload.function_id,
        is_primary=payload.is_primary,
        starts_at=_naive_utc(payload.starts_at),
        ends_at=_naive_utc(payload.ends_at),
        assigned_by=str(actor["id"]),
        reason=payload.reason,
    )
    db.add(assignment)
    try:
        await db.flush()
        await _write_audit(
            db,
            company_id=company_id,
            actor_user_id=actor["id"],
            subject_user_id=user_id,
            event_type="professional_function_assigned",
            resource_type="user_function_assignment",
            resource_id=str(assignment.id),
            reason=payload.reason,
            after_state=payload.model_dump_json(),
        )
        await db.commit()
        await db.refresh(assignment)
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Esta função já está atribuída a esta pessoa.") from exc
    return assignment


@router.get("/roles", response_model=list[AccessRoleResponse])
async def list_access_roles(
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    result = await db.execute(
        select(AccessRole)
        .where(AccessRole.company_id == _company_id(request))
        .order_by(AccessRole.name)
    )
    roles = result.scalars().all()
    return [
        AccessRoleResponse(**role.model_dump(), capability_ids=await _role_capability_ids(db, role.id))
        for role in roles
    ]


@router.post("/roles", response_model=AccessRoleResponse, status_code=status.HTTP_201_CREATED)
async def create_access_role(
    payload: AccessRoleCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    capability_ids = await _validate_capability_ids(db, payload.capability_ids)
    role = AccessRole(
        company_id=company_id,
        slug=payload.slug,
        name=payload.name.strip(),
        description=payload.description,
        default_scope=payload.default_scope,
    )
    db.add(role)
    try:
        await db.flush()
        await _replace_role_capabilities(db, role.id, capability_ids)
        await _write_audit(
            db,
            company_id=company_id,
            actor_user_id=actor["id"],
            event_type="access_role_created",
            resource_type="access_role",
            resource_id=str(role.id),
            after_state=payload.model_dump_json(),
        )
        await db.commit()
        await db.refresh(role)
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Já existe um papel com este identificador.") from exc
    return AccessRoleResponse(**role.model_dump(), capability_ids=capability_ids)


@router.put("/roles/{role_id}", response_model=AccessRoleResponse)
async def update_access_role(
    role_id: int,
    payload: AccessRoleUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    result = await db.execute(
        select(AccessRole).where(AccessRole.id == role_id, AccessRole.company_id == company_id)
    )
    role = result.scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=404, detail="Papel não encontrado.")
    if role.is_system:
        raise HTTPException(status_code=403, detail="Papéis do sistema não podem ser editados.")

    capability_ids = None
    if payload.capability_ids is not None:
        capability_ids = await _validate_capability_ids(db, payload.capability_ids)
        await _replace_role_capabilities(db, role.id, capability_ids)
    for field in ("name", "description", "default_scope", "is_active"):
        value = getattr(payload, field)
        if value is not None:
            setattr(role, field, value.strip() if field == "name" else value)
    role.updated_at = utcnow()
    await _write_audit(
        db,
        company_id=company_id,
        actor_user_id=actor["id"],
        event_type="access_role_updated",
        resource_type="access_role",
        resource_id=str(role.id),
        after_state=payload.model_dump_json(exclude_none=True),
    )
    await db.commit()
    await db.refresh(role)
    return AccessRoleResponse(
        **role.model_dump(),
        capability_ids=capability_ids if capability_ids is not None else await _role_capability_ids(db, role.id),
    )


@router.get("/responsibilities", response_model=list[ResponsibilityResponse])
async def list_responsibilities(
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    result = await db.execute(
        select(OperationalResponsibility)
        .where(OperationalResponsibility.company_id == _company_id(request))
        .order_by(OperationalResponsibility.name)
    )
    responsibilities = result.scalars().all()
    return [
        ResponsibilityResponse(
            **responsibility.model_dump(),
            capability_ids=await _responsibility_capability_ids(db, responsibility.id),
        )
        for responsibility in responsibilities
    ]


@router.post("/responsibilities", response_model=ResponsibilityResponse, status_code=status.HTTP_201_CREATED)
async def create_responsibility(
    payload: ResponsibilityCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    await _assert_team_in_company(db, company_id=company_id, team_id=payload.team_id)
    capability_ids = await _validate_capability_ids(db, payload.capability_ids)
    responsibility = OperationalResponsibility(
        company_id=company_id,
        function_id=payload.function_id,
        team_id=payload.team_id,
        slug=payload.slug,
        name=payload.name.strip(),
        description=payload.description,
        default_scope=payload.default_scope,
        is_sensitive=payload.is_sensitive,
    )
    db.add(responsibility)
    try:
        await db.flush()
        await _replace_responsibility_capabilities(db, responsibility.id, capability_ids)
        await _write_audit(
            db,
            company_id=company_id,
            actor_user_id=actor["id"],
            event_type="operational_responsibility_created",
            resource_type="operational_responsibility",
            resource_id=str(responsibility.id),
            after_state=payload.model_dump_json(),
        )
        await db.commit()
        await db.refresh(responsibility)
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Já existe uma responsabilidade com este identificador.") from exc
    return ResponsibilityResponse(**responsibility.model_dump(), capability_ids=capability_ids)


@router.put("/responsibilities/{responsibility_id}", response_model=ResponsibilityResponse)
async def update_responsibility(
    responsibility_id: int,
    payload: ResponsibilityUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    result = await db.execute(
        select(OperationalResponsibility).where(
            OperationalResponsibility.id == responsibility_id,
            OperationalResponsibility.company_id == company_id,
        )
    )
    responsibility = result.scalar_one_or_none()
    if not responsibility:
        raise HTTPException(status_code=404, detail="Responsabilidade não encontrada.")
    await _assert_team_in_company(db, company_id=company_id, team_id=payload.team_id)
    capability_ids = None
    if payload.capability_ids is not None:
        capability_ids = await _validate_capability_ids(db, payload.capability_ids)
        await _replace_responsibility_capabilities(db, responsibility.id, capability_ids)
    for field in ("name", "description", "function_id", "team_id", "default_scope", "is_sensitive", "is_active"):
        value = getattr(payload, field)
        if value is not None:
            setattr(responsibility, field, value.strip() if field == "name" else value)
    responsibility.updated_at = utcnow()
    await _write_audit(
        db,
        company_id=company_id,
        actor_user_id=actor["id"],
        event_type="operational_responsibility_updated",
        resource_type="operational_responsibility",
        resource_id=str(responsibility.id),
        after_state=payload.model_dump_json(exclude_none=True),
    )
    await db.commit()
    await db.refresh(responsibility)
    return ResponsibilityResponse(
        **responsibility.model_dump(),
        capability_ids=(
            capability_ids
            if capability_ids is not None
            else await _responsibility_capability_ids(db, responsibility.id)
        ),
    )


@router.get(
    "/responsibilities/{responsibility_id}/checklist-template",
    response_model=TaskChecklistTemplateResponse,
)
async def get_responsibility_checklist_template(
    responsibility_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    """Return the reusable checklist currently attached to a responsibility."""

    company_id = _company_id(request)
    responsibility_result = await db.execute(
        select(OperationalResponsibility).where(
            OperationalResponsibility.id == responsibility_id,
            OperationalResponsibility.company_id == company_id,
        )
    )
    if responsibility_result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Responsabilidade não encontrada.")

    template_result = await db.execute(
        select(TaskChecklistTemplate).where(
            TaskChecklistTemplate.company_id == company_id,
            TaskChecklistTemplate.responsibility_id == responsibility_id,
        )
    )
    template = template_result.scalar_one_or_none()
    if template is None:
        raise HTTPException(status_code=404, detail="Template de checklist não encontrado.")
    items_result = await db.execute(
        select(TaskChecklistTemplateItem)
        .where(TaskChecklistTemplateItem.template_id == template.id)
        .order_by(TaskChecklistTemplateItem.position, TaskChecklistTemplateItem.id)
    )
    items = [
        TaskChecklistTemplateItemInput(
            title=item.title,
            position=item.position,
            required=item.required,
        )
        for item in items_result.scalars().all()
    ]
    return TaskChecklistTemplateResponse(**template.model_dump(), items=items)


@router.put(
    "/responsibilities/{responsibility_id}/checklist-template",
    response_model=TaskChecklistTemplateResponse,
)
async def upsert_responsibility_checklist_template(
    responsibility_id: int,
    payload: TaskChecklistTemplateUpsert,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    """Create or replace a responsibility checklist with optimistic locking."""

    company_id = _company_id(request)
    responsibility_result = await db.execute(
        select(OperationalResponsibility).where(
            OperationalResponsibility.id == responsibility_id,
            OperationalResponsibility.company_id == company_id,
        )
    )
    if responsibility_result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Responsabilidade não encontrada.")

    normalized_items = []
    seen_positions: set[int] = set()
    for index, item in enumerate(payload.items):
        title = " ".join(item.title.split())
        if not title:
            raise HTTPException(status_code=422, detail="Itens do checklist devem ter título.")
        position = item.position if item.position is not None else index
        if position in seen_positions:
            raise HTTPException(status_code=422, detail="As posições do checklist devem ser únicas.")
        seen_positions.add(position)
        normalized_items.append((title, position, item.required))

    template_result = await db.execute(
        select(TaskChecklistTemplate)
        .where(
            TaskChecklistTemplate.company_id == company_id,
            TaskChecklistTemplate.responsibility_id == responsibility_id,
        )
        .with_for_update()
    )
    template = template_result.scalar_one_or_none()
    if template is not None:
        if payload.expected_version is not None and payload.expected_version != template.version:
            raise HTTPException(status_code=409, detail="O template foi alterado por outra pessoa.")
        template.version += 1
        template.updated_by = str(actor["id"])
        template.updated_at = utcnow()
        template.name = payload.name.strip()
        template.description = payload.description
        template.is_active = payload.is_active
        event_type = "task_checklist_template_updated"
    else:
        template = TaskChecklistTemplate(
            company_id=company_id,
            responsibility_id=responsibility_id,
            name=payload.name.strip(),
            description=payload.description,
            is_active=payload.is_active,
            created_by=str(actor["id"]),
            updated_by=str(actor["id"]),
        )
        db.add(template)
        try:
            await db.flush()
        except IntegrityError as exc:
            await db.rollback()
            raise HTTPException(status_code=409, detail="O template desta responsabilidade já existe.") from exc
        event_type = "task_checklist_template_created"

    await db.execute(
        delete(TaskChecklistTemplateItem).where(
            TaskChecklistTemplateItem.template_id == template.id
        )
    )
    for title, position, required in normalized_items:
        db.add(
            TaskChecklistTemplateItem(
                template_id=template.id,
                title=title,
                position=position,
                required=required,
            )
        )
    await db.flush()
    await _write_audit(
        db,
        company_id=company_id,
        actor_user_id=actor["id"],
        event_type=event_type,
        resource_type="task_checklist_template",
        resource_id=str(template.id),
        after_state=payload.model_dump_json(exclude_none=True),
    )
    await db.commit()
    await db.refresh(template)
    return TaskChecklistTemplateResponse(
        **template.model_dump(),
        items=[
            TaskChecklistTemplateItemInput(
                title=title,
                position=position,
                required=required,
            )
            for title, position, required in normalized_items
        ],
    )


@router.post("/users/{user_id}/roles", status_code=status.HTTP_201_CREATED)
async def assign_role(
    user_id: str,
    payload: RoleAssignmentCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    await _assert_user_in_company(db, company_id=company_id, user_id=user_id)
    role_result = await db.execute(
        select(AccessRole).where(AccessRole.id == payload.role_id, AccessRole.company_id == company_id)
    )
    if not role_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Papel não encontrado nesta empresa.")
    assignment = UserAccessRoleAssignment(
        company_id=company_id,
        user_id=user_id,
        role_id=payload.role_id,
        starts_at=_naive_utc(payload.starts_at),
        ends_at=_naive_utc(payload.ends_at),
        granted_by=str(actor["id"]),
        reason=payload.reason,
    )
    db.add(assignment)
    await db.flush()
    await _write_audit(
        db,
        company_id=company_id,
        actor_user_id=actor["id"],
        subject_user_id=user_id,
        event_type="access_role_assigned",
        resource_type="access_role_assignment",
        resource_id=str(assignment.id),
        reason=payload.reason,
        after_state=payload.model_dump_json(),
    )
    await db.commit()
    return {"id": assignment.id, "user_id": user_id, "role_id": payload.role_id}


@router.post("/users/{user_id}/responsibilities", status_code=status.HTTP_201_CREATED)
async def assign_responsibility(
    user_id: str,
    payload: ResponsibilityAssignmentCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    await _assert_user_in_company(db, company_id=company_id, user_id=user_id)
    responsibility_result = await db.execute(
        select(OperationalResponsibility).where(
            OperationalResponsibility.id == payload.responsibility_id,
            OperationalResponsibility.company_id == company_id,
            OperationalResponsibility.is_active.is_(True),
        )
    )
    if not responsibility_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Responsabilidade não encontrada nesta empresa.")
    existing_result = await db.execute(
        select(UserResponsibilityAssignment).where(
            UserResponsibilityAssignment.company_id == company_id,
            UserResponsibilityAssignment.user_id == user_id,
            UserResponsibilityAssignment.responsibility_id == payload.responsibility_id,
            UserResponsibilityAssignment.assignment_kind == payload.assignment_kind,
            UserResponsibilityAssignment.is_active.is_(True),
        )
    )
    existing = existing_result.scalar_one_or_none()
    if existing:
        # Bulk configuration is intentionally safe to retry. Returning the
        # active assignment avoids duplicate rows while preserving its audit
        # history and original grant date.
        return {
            "id": existing.id,
            "user_id": user_id,
            "responsibility_id": payload.responsibility_id,
        }
    assignment = UserResponsibilityAssignment(
        company_id=company_id,
        user_id=user_id,
        responsibility_id=payload.responsibility_id,
        assignment_kind=payload.assignment_kind,
        starts_at=_naive_utc(payload.starts_at),
        ends_at=_naive_utc(payload.ends_at),
        granted_by=str(actor["id"]),
        reason=payload.reason,
    )
    db.add(assignment)
    await db.flush()
    await _write_audit(
        db,
        company_id=company_id,
        actor_user_id=actor["id"],
        subject_user_id=user_id,
        event_type="responsibility_assigned",
        resource_type="responsibility_assignment",
        resource_id=str(assignment.id),
        reason=payload.reason,
        after_state=payload.model_dump_json(),
    )
    await db.commit()
    return {"id": assignment.id, "user_id": user_id, "responsibility_id": payload.responsibility_id}


@router.get("/coverage", response_model=list[CoverageResponse])
async def list_coverage(
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    """Return recent coverage plans with their responsibility distribution."""

    result = await db.execute(
        select(CoveragePlan)
        .where(CoveragePlan.company_id == _company_id(request))
        .order_by(CoveragePlan.created_at.desc())
        .limit(50)
    )
    plans = result.scalars().all()
    if not plans:
        return []

    assignment_result = await db.execute(
        select(CoverageAssignment)
        .where(CoverageAssignment.coverage_plan_id.in_([plan.id for plan in plans]))
        .order_by(CoverageAssignment.id)
    )
    assignments_by_plan: dict[int, list[CoverageAssignmentInput]] = {}
    for assignment in assignment_result.scalars().all():
        assignments_by_plan.setdefault(assignment.coverage_plan_id, []).append(
            CoverageAssignmentInput(
                responsibility_id=assignment.responsibility_id,
                target_user_id=assignment.target_user_id,
                mode=assignment.mode,
            )
        )
    return [
        CoverageResponse(
            **plan.model_dump(),
            assignments=assignments_by_plan.get(plan.id, []),
        )
        for plan in plans
    ]


@router.post("/coverage", response_model=CoverageResponse, status_code=status.HTTP_201_CREATED)
async def create_coverage(
    payload: CoverageCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    await _assert_user_in_company(db, company_id=company_id, user_id=payload.absent_user_id)
    for assignment in payload.assignments:
        await _assert_user_in_company(db, company_id=company_id, user_id=assignment.target_user_id)
    if not payload.assignments:
        raise HTTPException(status_code=400, detail="A cobertura precisa de pelo menos uma atribuição.")
    responsibility_ids = _normalize_ids(item.responsibility_id for item in payload.assignments)
    if responsibility_ids:
        result = await db.execute(
            select(OperationalResponsibility.id).where(
                OperationalResponsibility.company_id == company_id,
                OperationalResponsibility.id.in_(responsibility_ids),
                OperationalResponsibility.is_active.is_(True),
            )
        )
        found = {int(value) for value in result.scalars().all()}
        missing = [value for value in responsibility_ids if value not in found]
        if missing:
            raise HTTPException(status_code=400, detail=f"Responsabilidades inexistentes: {missing}")

    plan = CoveragePlan(
        company_id=company_id,
        absent_user_id=payload.absent_user_id,
        starts_at=_naive_utc(payload.starts_at),
        ends_at=_naive_utc(payload.ends_at),
        status="draft",
        reason=payload.reason,
        created_by=str(actor["id"]),
    )
    db.add(plan)
    await db.flush()
    for item in payload.assignments:
        db.add(
            CoverageAssignment(
                coverage_plan_id=plan.id,
                responsibility_id=item.responsibility_id,
                source_user_id=payload.absent_user_id,
                target_user_id=item.target_user_id,
                mode=item.mode,
            )
        )
    await _write_audit(
        db,
        company_id=company_id,
        actor_user_id=actor["id"],
        subject_user_id=payload.absent_user_id,
        event_type="coverage_plan_created",
        resource_type="coverage_plan",
        resource_id=str(plan.id),
        reason=payload.reason,
        after_state=payload.model_dump_json(),
    )
    try:
        await db.commit()
        await db.refresh(plan)
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="A cobertura contém atribuições duplicadas.") from exc
    return CoverageResponse(
        **plan.model_dump(),
        assignments=[item.model_dump() for item in payload.assignments],
    )


@router.post("/coverage/{coverage_id}/activate", response_model=CoverageResponse)
async def activate_coverage(
    coverage_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _company_id(request)
    result = await db.execute(
        select(CoveragePlan).where(
            CoveragePlan.id == coverage_id,
            CoveragePlan.company_id == company_id,
        )
    )
    plan = result.scalar_one_or_none()
    if not plan:
        raise HTTPException(status_code=404, detail="Plano de cobertura não encontrado.")
    if plan.status not in {"draft", "active"}:
        raise HTTPException(status_code=409, detail="Este plano não pode ser ativado.")
    plan.status = "active"
    plan.updated_at = utcnow()
    await _write_audit(
        db,
        company_id=company_id,
        actor_user_id=actor["id"],
        subject_user_id=plan.absent_user_id,
        event_type="coverage_plan_activated",
        resource_type="coverage_plan",
        resource_id=str(plan.id),
    )
    await db.commit()
    await db.refresh(plan)
    assignment_result = await db.execute(
        select(CoverageAssignment).where(CoverageAssignment.coverage_plan_id == plan.id)
    )
    assignments = [
        {
            "responsibility_id": item.responsibility_id,
            "target_user_id": item.target_user_id,
            "mode": item.mode,
        }
        for item in assignment_result.scalars().all()
    ]
    return CoverageResponse(**plan.model_dump(), assignments=assignments)


def _access_response(access) -> EffectiveAccessResponse:
    grants = [
        AccessGrantResponse(
            capability=grant.key,
            scope=grant.scope,
            source_type=grant.source_type,
            source_id=grant.source_id,
            source_name=grant.source_name,
            team_id=grant.team_id,
        )
        for grant in access.grants
    ]
    return EffectiveAccessResponse(
        user_id=access.user_id,
        company_id=access.company_id,
        team_ids=sorted(access.team_ids),
        capabilities=sorted(access.capability_keys),
        grants=grants,
        evaluated_at=access.evaluated_at,
    )


@router.get("/access/me", response_model=EffectiveAccessResponse)
async def get_my_access(
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(get_current_user),
):
    company_id = _company_id(request)
    access = await resolve_effective_access(
        db,
        company_id=company_id,
        user_id=str(actor["id"]),
        legacy_is_admin=bool(
            actor.get("is_superuser")
            or str(actor.get("role") or "").strip().lower()
            in {"admin", "administrator", "administrador"}
        ),
    )
    return _access_response(access)


@router.get("/access/users/{user_id}", response_model=EffectiveAccessResponse)
async def get_user_access(
    user_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    company_id = _company_id(request)
    await _assert_user_in_company(db, company_id=company_id, user_id=user_id)
    access = await resolve_effective_access(
        db,
        company_id=company_id,
        user_id=user_id,
        legacy_is_admin=await _is_legacy_admin(
            db,
            company_id=company_id,
            user_id=user_id,
        ),
    )
    return _access_response(access)
