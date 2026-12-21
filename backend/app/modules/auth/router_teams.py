from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import RequirePermission, get_current_user
from app.core.permissions import PermissionsRegistry
from app.modules.audit.service import record_audit_event
from app.modules.auth.models import Team, TeamCompany, TeamMember

router = APIRouter()


def _active_company_id(request: Request) -> int:
    company = getattr(request.state, "company", None)
    if not isinstance(company, dict) or company.get("id") is None:
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    return int(company["id"])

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

    team_ids = [team.id for team in teams if team.id is not None]
    counts_by_team: dict[int, int] = {}
    if team_ids:
        from sqlalchemy import func
        count_stmt = (
            select(TeamMember.team_id, func.count(TeamMember.id))
            .where(TeamMember.team_id.in_(team_ids))
            .group_by(TeamMember.team_id)
        )
        counts_by_team = {row[0]: int(row[1]) for row in (await db.execute(count_stmt)).all()}

    return [
        {
            "id": team.id,
            "name": team.name,
            "description": team.description,
            "member_count": counts_by_team.get(team.id, 0),
        }
        for team in teams
    ]

@router.get("/", response_model=List[TeamResponse])
async def list_teams(
    request: Request,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_view")),
):
    company_id = _active_company_id(request)
    stmt = (
        select(Team)
        .join(TeamCompany, TeamCompany.team_id == Team.id)
        .where(TeamCompany.company_id == company_id)
        .order_by(Team.name)
    )
    result = await db.execute(stmt)
    teams = result.scalars().all()

    team_ids = [t.id for t in teams if t.id is not None]
    counts_by_team: dict[int, int] = {}
    if team_ids:
        from sqlalchemy import func
        count_stmt = (
            select(TeamMember.team_id, func.count(TeamMember.id))
            .where(TeamMember.team_id.in_(team_ids))
            .group_by(TeamMember.team_id)
        )
        counts_by_team = {row[0]: int(row[1]) for row in (await db.execute(count_stmt)).all()}

    return [
        {
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "member_count": counts_by_team.get(t.id, 0),
        }
        for t in teams
    ]

@router.post("/", response_model=TeamResponse)
async def create_team(
    payload: TeamCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
):
    company_id = _active_company_id(request)

    existing = await db.execute(
        select(Team)
        .join(TeamCompany, TeamCompany.team_id == Team.id)
        .where(
            Team.name == payload.name,
            TeamCompany.company_id == int(company_id),
        )
    )
    team = existing.scalars().first()
    if team is not None:
        return {
            "id": team.id,
            "name": team.name,
            "description": team.description,
            "member_count": 0,
        }

    # Never attach another company's team to the active company just because
    # the global team name matches.
    other_company_team = await db.execute(select(Team).where(Team.name == payload.name))
    if other_company_team.scalars().first() is not None:
        raise HTTPException(status_code=409, detail="Já existe uma equipe com este nome em outra empresa.")

    team = Team(name=payload.name, description=payload.description)
    db.add(team)
    await db.flush()
    db.add(TeamCompany(team_id=team.id, company_id=int(company_id)))
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="user",
        actor_id=actor.get("id"),
        actor_name_snapshot=actor.get("name"),
        action="team.created",
        entity_type="team",
        entity_id=team.id,
        entity_label_snapshot=team.name,
        changes={"name": team.name, "description": team.description},
        metadata={"route": "legacy_teams"},
    )
    await db.commit()
    await db.refresh(team)
    
    return {
        "id": team.id,
        "name": team.name,
        "description": team.description,
        "member_count": 0
    }

@router.delete("/{team_id}")
async def delete_team(
    team_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_delete")),
):
    company_id = _active_company_id(request)
    team = await db.get(Team, team_id)
    if not team:
        raise HTTPException(404, "Team not found")

    mapping = await db.execute(
        select(TeamCompany).where(
            TeamCompany.team_id == team_id,
            TeamCompany.company_id == company_id,
        )
    )
    if mapping.scalar_one_or_none() is None:
        raise HTTPException(404, "Team not found")

    team_snapshot = {"name": team.name, "description": team.description}
    await db.execute(text("DELETE FROM team_members WHERE team_id = :tid"), {"tid": team_id})
    await db.execute(text("DELETE FROM team_companies WHERE team_id = :tid"), {"tid": team_id})
    await db.delete(team)
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="user",
        actor_id=actor.get("id"),
        actor_name_snapshot=actor.get("name"),
        action="team.deleted",
        entity_type="team",
        entity_id=team_id,
        entity_label_snapshot=team.name,
        changes=team_snapshot,
        metadata={"route": "legacy_teams"},
    )
    await db.commit()
    return {"message": "Team deleted"}
