from typing import List

from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db, create_company_schema
from app.core.company import Company, UserCompany

router = APIRouter()

@router.post("/")
async def create_new_company(
    data: dict = Body(...),
    db: AsyncSession = Depends(get_db)
):
    """
    Cria uma nova empresa e automaticamente gera o schema no banco de dados.
    """
    slug = data.get("slug")
    if not slug:
        raise HTTPException(400, "Slug é obrigatório")

    # Verifica se já existe
    existing = await db.execute(select(Company).where(Company.slug == slug))
    if existing.scalars().first():
        raise HTTPException(400, "Empresa com este slug já existe")

    new_company = Company(
        slug=slug,
        name=data.get("name"),
        trading_name=data.get("trading_name"),
        erp_server=data.get("erp_server"),
        erp_database=data.get("erp_database"),
        erp_user=data.get("erp_user"),
        erp_password=data.get("erp_password"),
        erp_driver=data.get("erp_driver", "ODBC Driver 17 for SQL Server"),
        schema_name=f"company_{slug}",
        is_active=True
    )
    db.add(new_company)
    await db.commit()
    await db.refresh(new_company)
    
    # Cria os schemas (se Postgres) e tabelas Nativas do SQLModel
    try:
        await create_company_schema(new_company.schema_name)
    except Exception as e:
        print(f"Erro ao criar schema: {e}")
        # Falha silenciosamente mas loga, pois pode ser SQLite local
        
    return new_company

@router.post("/{company_id}/users")
async def assign_user_to_company(
    company_id: int,
    user_id: str = Body(..., embed=True),
    role: str = Body("Admin", embed=True),
    db: AsyncSession = Depends(get_db)
):
    """
    Vincula um usuário a uma empresa.
    """
    # Verifica empresa
    company = await db.execute(select(Company).where(Company.id == company_id))
    if not company.scalars().first():
        raise HTTPException(404, "Empresa não encontrada")

    # Verifica se já está vinculado
    link = await db.execute(
        select(UserCompany).where(UserCompany.user_id == user_id, UserCompany.company_id == company_id)
    )
    if link.scalars().first():
        raise HTTPException(400, "Usuário já vinculado a esta empresa")

    new_link = UserCompany(
        user_id=user_id,
        company_id=company_id,
        role=role,
        is_default=False
    )
    db.add(new_link)
    await db.commit()
    return {"message": "Usuário vinculado com sucesso"}
