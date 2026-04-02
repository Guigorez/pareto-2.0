from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.company import Company, UserCompany

router = APIRouter()

@router.get("/me/companies")
async def get_my_companies(request: Request, db: AsyncSession = Depends(get_db)):
    """
    Retorna as empresas vinculadas ao usuário atual.
    Usado no frontend (Sidebar) para popular o Company Switcher.
    """
    user = getattr(request.state, "user", None)
    user_id = user.get("id") if user else "Nenhum"
    print(f"[AUTH] get_my_companies - user_id: {user_id}")
    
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

    # Busca a relação N:M original para usuários reais
    query = (
        select(Company, UserCompany.role, UserCompany.is_default)
        .join(UserCompany, UserCompany.company_id == Company.id)
        .where(UserCompany.user_id == user["id"])
        .where(Company.is_active == True)
        .order_by(UserCompany.is_default.desc(), Company.name)
    )
    
    result = await db.execute(query)
    
    response = []
    for company, role, is_default in result.all():
        response.append({
            "id": company.id,
            "slug": company.slug,
            "name": company.name,
            "trading_name": company.trading_name,
            "role": role,
            "is_default": is_default
        })
        
    return response
