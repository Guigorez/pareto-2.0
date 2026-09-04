from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.dependencies import RequirePermission
from app.core.permissions import PermissionsRegistry
from app.modules.audit.service import record_audit_event
from app.modules.auth.models import Role, RolePermission
from app.modules.auth.schemas import (
    PermissionSchema,
    RoleCreate,
    RoleResponse,
    RoleUpdate,
)

router = APIRouter()


def _active_company_id(request: Request) -> int:
    company = getattr(request.state, "company", None)
    if not isinstance(company, dict) or company.get("id") is None:
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    return int(company["id"])

# ========================
# AVAILABLE RESOURCES
# ========================
AVAILABLE_RESOURCES = [item.value for item in PermissionsRegistry]


# ========================
# ROLES CRUD
# ========================

@router.get("/", response_model=List[RoleResponse])
async def list_roles(db: AsyncSession = Depends(get_db), _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view"))):
    stmt = select(Role).options(selectinload(Role.permissions))
    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/", response_model=RoleResponse, status_code=201)
async def create_role(
    payload: RoleCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    # Check unique name
    existing = await db.execute(select(Role).where(Role.name == payload.name))
    if existing.scalars().first():
        raise HTTPException(400, f"Role '{payload.name}' already exists")

    role = Role(name=payload.name, description=payload.description)
    db.add(role)
    await db.flush()

    for perm in payload.permissions:
        db.add(RolePermission(
            role_id=role.id,
            resource=perm.resource,
            can_view=perm.can_view,
            can_edit=perm.can_edit,
            can_delete=perm.can_delete
        ))

    record_audit_event(
        db,
        company_id=_active_company_id(request),
        actor_type="user",
        actor_id=current_user.get("id"),
        actor_name_snapshot=current_user.get("name"),
        action="role.created",
        entity_type="role",
        entity_id=role.id,
        entity_label_snapshot=role.name,
        changes={
            "name": role.name,
            "description": role.description,
            "permissions": [perm.model_dump() for perm in payload.permissions],
        },
        metadata={"route": "legacy_roles"},
    )
    await db.commit()

    # Reload with permissions
    stmt = select(Role).where(Role.id == role.id).options(selectinload(Role.permissions))
    result = await db.execute(stmt)
    return result.scalars().first()


@router.put("/{role_id}", response_model=RoleResponse)
async def update_role(
    role_id: int,
    payload: RoleUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    if role_id == 1:
        raise HTTPException(403, "A função de Administrador não pode ser editada.")
    stmt = select(Role).where(Role.id == role_id).options(selectinload(Role.permissions))
    result = await db.execute(stmt)
    role = result.scalars().first()
    if not role:
        raise HTTPException(404, "Role not found")

    before = {"name": role.name, "description": role.description}
    if payload.name is not None:
        role.name = payload.name
    if payload.description is not None:
        role.description = payload.description

    record_audit_event(
        db,
        company_id=_active_company_id(request),
        actor_type="user",
        actor_id=current_user.get("id"),
        actor_name_snapshot=current_user.get("name"),
        action="role.updated",
        entity_type="role",
        entity_id=role.id,
        entity_label_snapshot=role.name,
        changes={
            "before": before,
            "after": {"name": role.name, "description": role.description},
        },
        metadata={"route": "legacy_roles"},
    )
    await db.commit()

    result = await db.execute(
        select(Role).where(Role.id == role_id).options(selectinload(Role.permissions))
    )
    return result.scalars().first()


@router.delete("/{role_id}")
async def delete_role(
    role_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_delete")),
):
    if role_id == 1:
        raise HTTPException(403, "A função de Administrador não pode ser excluída.")
    stmt = select(Role).where(Role.id == role_id)
    result = await db.execute(stmt)
    role = result.scalars().first()
    if not role:
        raise HTTPException(404, "Role not found")

    role_snapshot = {"name": role.name, "description": role.description}
    await db.delete(role)
    record_audit_event(
        db,
        company_id=_active_company_id(request),
        actor_type="user",
        actor_id=current_user.get("id"),
        actor_name_snapshot=current_user.get("name"),
        action="role.deleted",
        entity_type="role",
        entity_id=role_id,
        entity_label_snapshot=role.name,
        changes=role_snapshot,
        metadata={"route": "legacy_roles"},
    )
    await db.commit()
    return {"message": "Role deleted"}


@router.put("/{role_id}/permissions", response_model=RoleResponse)
async def update_permissions(
    role_id: int,
    permissions: List[PermissionSchema],
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit"))
):
    if role_id == 1:
        raise HTTPException(403, "O Administrador já possui acesso irrestrito ao sistema por padrão.")
    stmt = select(Role).where(Role.id == role_id).options(selectinload(Role.permissions))
    result = await db.execute(stmt)
    role = result.scalars().first()
    if not role:
        raise HTTPException(404, "Role not found")

    before_permissions = [
        {
            "resource": perm.resource,
            "can_view": perm.can_view,
            "can_edit": perm.can_edit,
            "can_delete": perm.can_delete,
        }
        for perm in role.permissions
    ]
    after_permissions = [perm.model_dump() for perm in permissions]

    # Delete existing permissions
    for perm in role.permissions:
        await db.delete(perm)

    # Insert new
    for perm in permissions:
        db.add(RolePermission(
            role_id=role_id,
            resource=perm.resource,
            can_view=perm.can_view,
            can_edit=perm.can_edit,
            can_delete=perm.can_delete
        ))

    record_audit_event(
        db,
        company_id=_active_company_id(request),
        actor_type="user",
        actor_id=current_user.get("id"),
        actor_name_snapshot=current_user.get("name"),
        action="role.permissions_updated",
        entity_type="role",
        entity_id=role.id,
        entity_label_snapshot=role.name,
        changes={"before": before_permissions, "after": after_permissions},
        metadata={"route": "legacy_roles"},
    )
    await db.commit()

    result = await db.execute(
        select(Role).where(Role.id == role_id).options(selectinload(Role.permissions))
    )
    return result.scalars().first()


@router.get("/resources")
async def list_resources(_: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view"))):
    return AVAILABLE_RESOURCES



