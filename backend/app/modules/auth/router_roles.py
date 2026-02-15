from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.modules.auth.models import Role, RolePermission, User
from app.modules.auth.schemas import (
    RoleCreate, RoleUpdate, RoleResponse,
    PermissionSchema, UserResponse, UserUpdate, UserRoleAssign, PasswordChange
)
from app.core.security import get_password_hash, verify_password

router = APIRouter()

# ========================
# AVAILABLE RESOURCES
# ========================
AVAILABLE_RESOURCES = [
    "/dashboard",
    "/sales",
    "/finance",
    "/purchases",
    "/tasks",
    "/settings",
]


# ========================
# ROLES CRUD
# ========================

@router.get("/", response_model=List[RoleResponse])
async def list_roles(db: AsyncSession = Depends(get_db)):
    stmt = select(Role).options(selectinload(Role.permissions))
    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/", response_model=RoleResponse, status_code=201)
async def create_role(payload: RoleCreate, db: AsyncSession = Depends(get_db)):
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
async def update_role(role_id: int, payload: RoleUpdate, db: AsyncSession = Depends(get_db)):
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
async def delete_role(role_id: int, db: AsyncSession = Depends(get_db)):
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
    db: AsyncSession = Depends(get_db)
):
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
async def list_resources():
    return AVAILABLE_RESOURCES


# ========================
# USER MANAGEMENT
# ========================

@router.get("/users", response_model=List[UserResponse])
async def list_users(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User))
    return result.scalars().all()


@router.put("/users/{user_id}", response_model=UserResponse)
async def update_user(user_id: int, payload: UserUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalars().first()
    if not user:
        raise HTTPException(404, "User not found")

    if payload.full_name is not None:
        user.full_name = payload.full_name
    if payload.email is not None:
        user.email = payload.email
    if payload.avatar_base64 is not None:
        user.avatar_base64 = payload.avatar_base64

    await db.commit()
    return user


@router.put("/users/{user_id}/role")
async def assign_user_role(user_id: int, payload: UserRoleAssign, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalars().first()
    if not user:
        raise HTTPException(404, "User not found")

    user.role_id = payload.role_id
    await db.commit()
    return {"message": "Role assigned", "user_id": user_id, "role_id": payload.role_id}


@router.put("/users/{user_id}/password")
async def change_password(user_id: int, payload: PasswordChange, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalars().first()
    if not user:
        raise HTTPException(404, "User not found")

    if not verify_password(payload.old_password, user.hashed_password):
        raise HTTPException(400, "Incorrect current password")

    user.hashed_password = get_password_hash(payload.new_password)
    await db.commit()
    return {"message": "Password changed"}
