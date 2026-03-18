import uuid
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db

router = APIRouter()

class MemberResponse(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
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

@router.on_event("startup")
async def ensure_role_id_column():
    """Ensure the user table has the role_id column."""
    from app.core.database import async_engine
    async with async_engine.connect() as conn:
        try:
            await conn.execute(text('ALTER TABLE "user" ADD COLUMN IF NOT EXISTS role_id INTEGER REFERENCES roles(id)'))
            await conn.commit()
        except Exception as e:
            print(f"Error ensuring role_id column: {e}")

@router.get("/", response_model=List[MemberResponse])
async def list_members(db: AsyncSession = Depends(get_db)):
    # Using raw SQL because 'user' is managed by Better Auth
    query = text("""
        SELECT id, email, name as full_name, TRUE as is_active, FALSE as is_superuser, role_id, image as avatar_base64
        FROM "user"
    """)
    result = await db.execute(query)
    members = []
    for row in result.fetchall():
        d = dict(row._mapping)
        members.append(MemberResponse(**d))
    return members

@router.post("/", response_model=MemberResponse)
async def create_member(payload: MemberCreate, db: AsyncSession = Depends(get_db)):
    if not payload.email.endswith("@animoshop.com.br"):
        raise HTTPException(status_code=400, detail="Only @animoshop.com.br emails are allowed")
    
    # Check if exists
    check_query = text('SELECT id FROM "user" WHERE email = :email')
    res = await db.execute(check_query, {"email": payload.email})
    if res.fetchone():
        raise HTTPException(status_code=400, detail="Member already exists")
    
    new_id = str(uuid.uuid4())
    now = datetime.utcnow()
    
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
async def assign_role(user_id: str, payload: MemberRoleUpdate, db: AsyncSession = Depends(get_db)):
    update_query = text("""
        UPDATE "user"
        SET role_id = :role_id, "updatedAt" = :updatedAt
        WHERE id = :user_id
    """)
    await db.execute(update_query, {
        "role_id": payload.role_id,
        "updatedAt": datetime.utcnow(),
        "user_id": user_id
    })
    await db.commit()
    return {"message": "Role updated"}

@router.delete("/{user_id}")
async def delete_member(user_id: str, db: AsyncSession = Depends(get_db)):
    # Delete the user. Better Auth might depend on this table so cascading is important.
    # The session table uses foreign keys.
    await db.execute(text('DELETE FROM "session" WHERE "userId" = :user_id'), {"user_id": user_id})
    await db.execute(text('DELETE FROM "account" WHERE "userId" = :user_id'), {"user_id": user_id})
    await db.execute(text('DELETE FROM user_companies WHERE user_id = :user_id'), {"user_id": user_id})
    await db.execute(text('DELETE FROM "user" WHERE id = :user_id'), {"user_id": user_id})
    await db.commit()
    return {"message": "Member deleted"}

