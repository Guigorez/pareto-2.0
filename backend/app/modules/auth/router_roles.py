from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.dependencies import get_current_user, RequirePermission
from app.core.permissions import PermissionsRegistry
from app.modules.auth.models import Role, RolePermission
from app.modules.auth.schemas import (
    PermissionSchema,
    RoleCreate,
    RoleResponse,
    RoleUpdate,
)

router = APIRouter()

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
async def create_role(payload: RoleCreate, db: AsyncSession = Depends(get_db), _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit"))):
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

    await db.commit()

    # Reload with permissions
    stmt = select(Role).where(Role.id == role.id).options(selectinload(Role.permissions))
    result = await db.execute(stmt)
    return result.scalars().first()


@router.put("/{role_id}", response_model=RoleResponse)
async def update_role(role_id: int, payload: RoleUpdate, db: AsyncSession = Depends(get_db), current_user: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit"))):
    if role_id == 1:
        raise HTTPException(403, "A função de Administrador não pode ser editada.")
    stmt = select(Role).where(Role.id == role_id).options(selectinload(Role.permissions))
    result = await db.execute(stmt)
    role = result.scalars().first()
    if not role:
        raise HTTPException(404, "Role not found")

    if payload.name is not None:
        role.name = payload.name
    if payload.description is not None:
        role.description = payload.description

    await db.commit()

    result = await db.execute(
        select(Role).where(Role.id == role_id).options(selectinload(Role.permissions))
    )
    return result.scalars().first()


@router.delete("/{role_id}")
async def delete_role(role_id: int, db: AsyncSession = Depends(get_db), current_user: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_delete"))):
    if role_id == 1:
        raise HTTPException(403, "A função de Administrador não pode ser excluída.")
    stmt = select(Role).where(Role.id == role_id)
    result = await db.execute(stmt)
    role = result.scalars().first()
    if not role:
        raise HTTPException(404, "Role not found")

    await db.delete(role)
    await db.commit()
    return {"message": "Role deleted"}


@router.put("/{role_id}/permissions", response_model=RoleResponse)
async def update_permissions(
    role_id: int,
    permissions: List[PermissionSchema],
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

    await db.commit()

    result = await db.execute(
        select(Role).where(Role.id == role_id).options(selectinload(Role.permissions))
    )
    return result.scalars().first()


@router.get("/resources")
async def list_resources(_: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view"))):
    return AVAILABLE_RESOURCES



