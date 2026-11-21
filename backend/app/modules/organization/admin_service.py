"""Domain persistence and validation helpers extracted from organization/router.py."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Iterable, Optional

from fastapi import HTTPException, Request
from sqlalchemy import delete, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.company import UserCompany
from app.core.superuser import is_explicit_superuser_email
from app.modules.audit.sanitizer import dumps_sanitized, sanitize_value
from app.modules.audit.service import record_audit_event
from app.modules.auth.models import Team, TeamCompany
from app.modules.organization.capabilities import is_capability_implemented
from app.modules.organization.models import (
    AccessCapability,
    AccessRoleCapability,
    OrganizationAuditEvent,
    OrganizationTeamMembership,
    ResponsibilityCapability,
    UserFunctionAssignment,
    UserResponsibilityAssignment,
)


def company_id_from_request(request: Request) -> int:
    company = getattr(request.state, "company", None)
    if not company or not company.get("id"):
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    return int(company["id"])


def naive_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def normalize_ids(values: Iterable[int]) -> list[int]:
    return sorted({int(value) for value in values})


async def assert_user_in_company(db: AsyncSession, *, company_id: int, user_id: str) -> None:
    """Keep assignments tenant-scoped even though Better Auth owns identities."""
    result = await db.execute(
        select(UserCompany.user_id).where(
            UserCompany.company_id == company_id,
            UserCompany.user_id == str(user_id),
        )
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Pessoa não encontrada nesta empresa.")


async def assert_team_in_company(
    db: AsyncSession, *, company_id: int, team_id: Optional[int]
) -> None:
    if team_id is None:
        return
    result = await db.execute(
        select(Team.id)
        .join(TeamCompany, TeamCompany.team_id == Team.id)
        .where(Team.id == team_id, TeamCompany.company_id == company_id)
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Equipe não encontrada nesta empresa.")


async def is_legacy_admin(db: AsyncSession, *, company_id: int, user_id: str) -> bool:
    """Bridge legacy RBAC administrator into the access resolver."""
    result = await db.execute(
        text(
            """
            SELECT u.email
            FROM "user" AS u
            JOIN user_companies AS uc
              ON uc.user_id = u.id AND uc.company_id = :company_id
            WHERE u.id = :user_id
            """
        ),
        {"company_id": company_id, "user_id": str(user_id)},
    )
    return is_explicit_superuser_email(result.scalar_one_or_none())


async def validate_capability_ids(db: AsyncSession, capability_ids: Iterable[int]) -> list[int]:
    normalized = normalize_ids(capability_ids)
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


async def write_org_audit(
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


async def role_capability_ids(db: AsyncSession, role_id: int) -> list[int]:
    result = await db.execute(
        select(AccessRoleCapability.capability_id)
        .where(AccessRoleCapability.role_id == role_id)
        .order_by(AccessRoleCapability.capability_id)
    )
    return [int(value) for value in result.scalars().all()]


async def responsibility_capability_ids(
    db: AsyncSession, responsibility_id: int
) -> list[int]:
    result = await db.execute(
        select(ResponsibilityCapability.capability_id)
        .where(ResponsibilityCapability.responsibility_id == responsibility_id)
        .order_by(ResponsibilityCapability.capability_id)
    )
    return [int(value) for value in result.scalars().all()]


async def replace_role_capabilities(
    db: AsyncSession, role_id: int, capability_ids: Iterable[int]
) -> None:
    await db.execute(delete(AccessRoleCapability).where(AccessRoleCapability.role_id == role_id))
    for capability_id in normalize_ids(capability_ids):
        db.add(AccessRoleCapability(role_id=role_id, capability_id=capability_id))


async def replace_responsibility_capabilities(
    db: AsyncSession,
    responsibility_id: int,
    capability_ids: Iterable[int],
) -> None:
    await db.execute(
        delete(ResponsibilityCapability).where(
            ResponsibilityCapability.responsibility_id == responsibility_id
        )
    )
    for capability_id in normalize_ids(capability_ids):
        db.add(
            ResponsibilityCapability(
                responsibility_id=responsibility_id,
                capability_id=capability_id,
            )
        )


async def build_organization_overview(db: AsyncSession, company_id: int) -> dict:
    teams_result = await db.execute(
        select(OrganizationTeamMembership)
        .where(
            OrganizationTeamMembership.company_id == company_id,
            OrganizationTeamMembership.is_active.is_(True),
        )
        .order_by(OrganizationTeamMembership.created_at)
    )
    functions_result = await db.execute(
        select(UserFunctionAssignment)
        .where(
            UserFunctionAssignment.company_id == company_id,
            UserFunctionAssignment.is_active.is_(True),
        )
        .order_by(UserFunctionAssignment.created_at)
    )
    resp_result = await db.execute(
        select(UserResponsibilityAssignment)
        .where(
            UserResponsibilityAssignment.company_id == company_id,
            UserResponsibilityAssignment.is_active.is_(True),
        )
        .order_by(UserResponsibilityAssignment.created_at)
    )
    return {
        "team_memberships": teams_result.scalars().all(),
        "function_assignments": functions_result.scalars().all(),
        "responsibility_assignments": resp_result.scalars().all(),
    }
