import structlog
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.company import Company, UserCompany
from app.modules.auth.models import TeamMember, TeamCompany

router = APIRouter()
log = structlog.get_logger("auth.companies")

@router.get("/me/companies")
async def get_my_companies(request: Request, db: AsyncSession = Depends(get_db)):
    """
    Retorna as empresas vinculadas ao usuário atual.
    Usado no frontend (Sidebar) para popular o Company Switcher.
    Considera os acessos diretos e os acessos via time.
    """
    user = getattr(request.state, "user", None)
    user_id = user.get("id") if user else None
    log.debug("auth.get_my_companies", user_id=user_id)
    
    if not user:
        raise HTTPException(status_code=401, detail="Não autenticado.")

    # Se for o usuário de desenvolvimento, retorna todas as empresas ativas
    if user["id"] == "dev_user_fixed_id":
        query = (
            select(Company)
            .where(Company.is_active == True)
            .order_by(Company.name)
        )
        result = await db.execute(query)
        
        response = []
        for company in result.scalars().all():
            response.append({
                "id": company.id,
                "slug": company.slug,
                "name": company.name,
                "trading_name": company.trading_name,
                "role": "admin",
                "is_default": True if company.slug == "novoon" else False # Ajuste conforme necessário
            })
        return response

    # Busca a relação N:M original para usuários reais (Acesso direto)
    query_direct = (
        select(Company, UserCompany.role, UserCompany.is_default)
        .join(UserCompany, UserCompany.company_id == Company.id)
        .where(UserCompany.user_id == user["id"])
        .where(Company.is_active == True)
    )
    result_direct = await db.execute(query_direct)
    direct_companies = result_direct.all()
    
    # Busca os acessos que vêm dos times que o usuário participa
    query_teams = (
        select(Company, TeamCompany.role)
        .join(TeamCompany, TeamCompany.company_id == Company.id)
        .join(TeamMember, TeamMember.team_id == TeamCompany.team_id)
        .where(TeamMember.user_id == user["id"])
        .where(Company.is_active == True)
    )
    result_teams = await db.execute(query_teams)
    team_companies = result_teams.all()
    
    companies_dict = {}
    
    # Adiciona acessos via time primeiro
    for company, role in team_companies:
        companies_dict[company.id] = {
            "id": company.id,
            "slug": company.slug,
            "name": company.name,
            "trading_name": company.trading_name,
            "role": role,
            "is_default": False
        }
        
    # Adiciona/Sobrescreve com acessos diretos (podem ter is_default = True ou role específico)
    for company, role, is_default in direct_companies:
        companies_dict[company.id] = {
            "id": company.id,
            "slug": company.slug,
            "name": company.name,
            "trading_name": company.trading_name,
            "role": role,
            "is_default": is_default
        }
        
    response = list(companies_dict.values())
    response.sort(key=lambda x: (not x["is_default"], x["name"]))
    
    return response
