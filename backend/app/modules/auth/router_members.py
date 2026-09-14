import uuid
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user, RequirePermission
from app.core.permissions import PermissionsRegistry
from app.core.time import utcnow
from app.modules.audit.service import record_audit_event

router = APIRouter()


def _active_company_id(request: Request) -> int:
    company = getattr(request.state, "company", None)
    if not isinstance(company, dict) or company.get("id") is None:
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    return int(company["id"])

class MemberResponse(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
    nickname: Optional[str] = None
    is_active: bool = True
    is_superuser: bool = False
    role_id: Optional[int] = None
    avatar_base64: Optional[str] = None

class MemberCreate(BaseModel):
    email: EmailStr
    full_name: str
    role_id: Optional[int] = None

class MemberRoleUpdate(BaseModel):
    role_id: Optional[int] = None

class MemberUpdate(BaseModel):
    full_name: Optional[str] = None
    nickname: Optional[str] = None
    email: Optional[EmailStr] = None
    avatar_base64: Optional[str] = None

@router.on_event("startup")
async def ensure_columns():
    """Ensure the user table has the necessary columns."""
    from app.core.database import async_engine
    async with async_engine.connect() as conn:
        try:
            await conn.execute(text('ALTER TABLE "user" ADD COLUMN IF NOT EXISTS role_id INTEGER REFERENCES roles(id)'))
            await conn.execute(text('ALTER TABLE "user" ADD COLUMN IF NOT EXISTS nickname TEXT'))
            await conn.commit()
        except Exception as e:
            print(f"Error ensuring columns: {e}")

@router.get("/me")
async def get_me(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    user_data = dict(user)
    if user.get("id"):
        stmt = text('SELECT name, nickname, image as avatar_base64 FROM "user" WHERE id = :id')
        res = await db.execute(stmt, {"id": user.get("id")})
        row = res.mappings().first()
        if row:
            if row["avatar_base64"]:
                user_data["avatar_base64"] = row["avatar_base64"]
                user_data["image"] = row["avatar_base64"]
            if row["nickname"]:
                user_data["nickname"] = row["nickname"]
            if row["name"] and user_data.get("name") in ("Usuário", None):
                user_data["name"] = row["name"]
    return user_data

@router.get("/", response_model=List[MemberResponse])
async def list_members(db: AsyncSession = Depends(get_db), _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view"))):
    # Using raw SQL because 'user' is managed by Better Auth
    query = text("""
        SELECT id, email, name as full_name, nickname, TRUE as is_active, FALSE as is_superuser, role_id, image as avatar_base64
        FROM "user"
    """)
    result = await db.execute(query)
    members = []
    for row in result.fetchall():
        d = dict(row._mapping)
        members.append(MemberResponse(**d))
    return members

@router.post("/", response_model=MemberResponse)
async def create_member(
    payload: MemberCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    if payload.role_id == 1 and not current_user.get("is_superuser"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar novos administradores.")

    if not payload.email.endswith("@animoshop.com.br"):
        raise HTTPException(status_code=400, detail="Only @animoshop.com.br emails are allowed")
    
    # Check if exists
    check_query = text('SELECT id FROM "user" WHERE email = :email')
    res = await db.execute(check_query, {"email": payload.email})
    if res.fetchone():
        raise HTTPException(status_code=400, detail="Member already exists")
    
    new_id = str(uuid.uuid4())
    now = utcnow()
    
    insert_query = text("""
        INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt", role_id)
        VALUES (:id, :name, :email, :emailVerified, :createdAt, :updatedAt, :role_id)
        RETURNING id, email, name, role_id, image
    """)
    
    result = await db.execute(insert_query, {
        "id": new_id,
        "name": payload.full_name,
        "email": payload.email,
        "emailVerified": False,
        "createdAt": now,
        "updatedAt": now,
        "role_id": payload.role_id
    })
    record_audit_event(
        db,
        company_id=_active_company_id(request),
        actor_type="user",
        actor_id=current_user.get("id"),
        actor_name_snapshot=current_user.get("name"),
        action="member.created",
        entity_type="member",
        entity_id=new_id,
        entity_label_snapshot=str(payload.email),
        changes={
            "email": str(payload.email),
            "name": payload.full_name,
            "role_id": payload.role_id,
        },
        metadata={"route": "legacy_members"},
    )
    await db.commit()
    
    row = result.fetchone()
    d = dict(row._mapping)
    return MemberResponse(
        id=d["id"],
        email=d["email"],
        full_name=d["name"],
        is_active=True,
        is_superuser=False,
        role_id=d["role_id"],
        avatar_base64=d["image"]
    )

@router.put("/{user_id}/role")
async def assign_role(
    user_id: str,
    payload: MemberRoleUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    if payload.role_id == 1 and not current_user.get("is_superuser"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem promover usuários a administrador.")
    previous_result = await db.execute(
        text('SELECT id, email, role_id FROM "user" WHERE id = :user_id'),
        {"user_id": user_id},
    )
    previous = previous_result.mappings().first()
    if previous is None:
        raise HTTPException(status_code=404, detail="Membro não encontrado")

    update_query = text("""
        UPDATE "user"
        SET role_id = :role_id, "updatedAt" = :updatedAt
        WHERE id = :user_id
    """)
    await db.execute(update_query, {
        "role_id": payload.role_id,
        "updatedAt": utcnow(),
        "user_id": user_id
    })
    record_audit_event(
        db,
        company_id=_active_company_id(request),
        actor_type="user",
        actor_id=current_user.get("id"),
        actor_name_snapshot=current_user.get("name"),
        action="member.role_changed",
        entity_type="member",
        entity_id=user_id,
        entity_label_snapshot=previous["email"],
        changes={"role_id": {"before": previous["role_id"], "after": payload.role_id}},
        metadata={"route": "legacy_members"},
    )
    await db.commit()
    return {"message": "Role updated"}

@router.put("/{user_id}")
async def update_member(
    user_id: str,
    payload: MemberUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    # Verifica se o usuário está atualizando a si mesmo ou é superusuário
    if user_id != current_user.get("id") and not current_user.get("is_superuser"):
        raise HTTPException(status_code=403, detail="Não autorizado a atualizar este membro")
    
    update_fields = []
    params = {"user_id": user_id, "updatedAt": utcnow()}
    
    if payload.full_name is not None:
        update_fields.append("name = :name")
        params["name"] = payload.full_name
    if payload.nickname is not None:
        update_fields.append("nickname = :nickname")
        params["nickname"] = payload.nickname
    if payload.email is not None:
        update_fields.append("email = :email")
        params["email"] = payload.email
    if payload.avatar_base64 is not None:
        update_fields.append("image = :image")
        params["image"] = payload.avatar_base64
    if not update_fields:
        return {"message": "No fields to update"}

    previous_result = await db.execute(
        text('SELECT id, email, name, nickname, image FROM "user" WHERE id = :user_id'),
        {"user_id": user_id},
    )
    previous = previous_result.mappings().first()
    if previous is None:
        raise HTTPException(status_code=404, detail="Membro não encontrado")
        
    set_clause = ", ".join(update_fields) + ', "updatedAt" = :updatedAt'
    
    update_query = text(f"""
        UPDATE "user"
        SET {set_clause}
        WHERE id = :user_id
    """)
    
    await db.execute(update_query, params)
    audit_changes = {}
    for field, column in (
        ("full_name", "name"),
        ("nickname", "nickname"),
        ("email", "email"),
    ):
        value = getattr(payload, field)
        if value is not None:
            audit_changes[field] = {
                "before": previous[column],
                "after": str(value) if field == "email" else value,
            }
    if payload.avatar_base64 is not None:
        audit_changes["avatar_base64"] = {
            "before_present": bool(previous["image"]),
            "after_present": True,
        }
    record_audit_event(
        db,
        company_id=_active_company_id(request),
        actor_type="user",
        actor_id=current_user.get("id"),
        actor_name_snapshot=current_user.get("name"),
        action="member.updated",
        entity_type="member",
        entity_id=user_id,
        entity_label_snapshot=str(payload.email or previous["email"]),
        changes=audit_changes,
        metadata={"route": "legacy_members", "self_update": user_id == current_user.get("id")},
    )
    await db.commit()
    return {"message": "Member updated"}

@router.delete("/{user_id}")
async def delete_member(
    user_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_delete")),
):
    # Check if user is admin (cannot be deleted this way, usually)
    if user_id == "user_2sZ9R09B3tq3HhT9sUa3lC22xXx": # Just an example if you want to hardcode the primary admin
        raise HTTPException(status_code=403, detail="The root administrator cannot be deleted.")
    previous_result = await db.execute(
        text('SELECT id, email, name, role_id FROM "user" WHERE id = :user_id'),
        {"user_id": user_id},
    )
    previous = previous_result.mappings().first()
    if previous is None:
        raise HTTPException(status_code=404, detail="Membro não encontrado")
    # Delete the user. Better Auth might depend on this table so cascading is important.
    # The session table uses foreign keys.
    await db.execute(text('DELETE FROM team_members WHERE user_id = :user_id'), {"user_id": user_id})
    await db.execute(text('DELETE FROM "session" WHERE "userId" = :user_id'), {"user_id": user_id})
    await db.execute(text('DELETE FROM "account" WHERE "userId" = :user_id'), {"user_id": user_id})
    await db.execute(text('DELETE FROM user_companies WHERE user_id = :user_id'), {"user_id": user_id})
    await db.execute(text('DELETE FROM "user" WHERE id = :user_id'), {"user_id": user_id})
    record_audit_event(
        db,
        company_id=_active_company_id(request),
        actor_type="user",
        actor_id=current_user.get("id"),
        actor_name_snapshot=current_user.get("name"),
        action="member.deleted",
        entity_type="member",
        entity_id=user_id,
        entity_label_snapshot=previous["email"],
        changes={
            "email": previous["email"],
            "name": previous["name"],
            "role_id": previous["role_id"],
        },
        metadata={"route": "legacy_members"},
    )
    await db.commit()
    return {"message": "Member deleted"}

