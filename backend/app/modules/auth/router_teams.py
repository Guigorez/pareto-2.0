from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import RequirePermission, get_current_user
from app.core.permissions import PermissionsRegistry
from app.modules.auth.models import Team, TeamCompany, TeamMember

router = APIRouter()

class TeamCreate(BaseModel):
    name: str
    description: str | None = None

class TeamResponse(BaseModel):
    id: int
    name: str
    description: str | None = None
    member_count: int = 0


@router.get("/mine", response_model=List[TeamResponse])
async def list_my_teams(
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """Return only teams the authenticated user belongs to."""
    stmt = (
        select(Team)
        .join(TeamCompany, TeamCompany.team_id == Team.id)
        .where(TeamCompany.company_id == request.state.company["id"])
    )
    is_admin = current_user.get("is_superuser") or str(current_user.get("role", "")).lower() == "admin"
    if not is_admin:
        stmt = stmt.join(TeamMember, TeamMember.team_id == Team.id).where(
            TeamMember.user_id == current_user["id"]
        )
    stmt = stmt.order_by(Team.name)
    result = await db.execute(stmt)
    teams = result.scalars().all()

    response = []
    for team in teams:
        count_stmt = select(TeamMember).where(TeamMember.team_id == team.id)
        count_result = await db.execute(count_stmt)
        response.append({
            "id": team.id,
            "name": team.name,
            "description": team.description,
            "member_count": len(count_result.scalars().all()),
        })
    return response

@router.get("/", response_model=List[TeamResponse])
async def list_teams(db: AsyncSession = Depends(get_db), _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view"))):
    stmt = select(Team)
    result = await db.execute(stmt)
    teams = result.scalars().all()
    
    response = []
    for t in teams:
        count_stmt = select(TeamMember).where(TeamMember.team_id == t.id)
        count_res = await db.execute(count_stmt)
        response.append({
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "member_count": len(count_res.scalars().all())
        })
    return response

@router.post("/", response_model=TeamResponse)
async def create_team(
    payload: TeamCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company = getattr(request.state, "company", None)
    company_id = company.get("id") if company else None
    if not company_id:
        raise HTTPException(400, "Contexto de empresa não fornecido.")

    existing = await db.execute(select(Team).where(Team.name == payload.name))
    team = existing.scalars().first()
    if team is not None:
        # Idempotent repair for teams created by the legacy endpoint, which
        # previously omitted their company projection.
        mapping = await db.execute(
            select(TeamCompany).where(
                TeamCompany.team_id == team.id,
                TeamCompany.company_id == int(company_id),
            )
        )
        if mapping.scalar_one_or_none() is None:
            db.add(TeamCompany(team_id=team.id, company_id=int(company_id)))
            await db.commit()
        return {
            "id": team.id,
            "name": team.name,
            "description": team.description,
            "member_count": 0,
        }
        
    team = Team(name=payload.name, description=payload.description)
    db.add(team)
    await db.flush()
    db.add(TeamCompany(team_id=team.id, company_id=int(company_id)))
    await db.commit()
    await db.refresh(team)
    
    return {
        "id": team.id,
        "name": team.name,
        "description": team.description,
        "member_count": 0
    }

@router.delete("/{team_id}")
async def delete_team(team_id: int, db: AsyncSession = Depends(get_db), _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_delete"))):
    team = await db.get(Team, team_id)
    if not team:
        raise HTTPException(404, "Team not found")
        
    await db.execute(text("DELETE FROM team_members WHERE team_id = :tid"), {"tid": team_id})
    await db.delete(team)
    await db.commit()
    return {"message": "Team deleted"}
