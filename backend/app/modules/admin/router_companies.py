
from fastapi import APIRouter, Body, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db, create_company_schema
from app.core.company import Company, UserCompany
from app.core.dependencies import RequirePermission
from app.core.permissions import PermissionsRegistry
from app.modules.audit.service import record_audit_event

router = APIRouter()

@router.post("/")
async def create_new_company(
    request: Request,
    data: dict = Body(...),
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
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
    await db.flush()
    record_audit_event(
        db,
        company_id=new_company.id,
        actor_type="user",
        actor_id=actor.get("id"),
        actor_name_snapshot=actor.get("name"),
        action="organization.company_created",
        entity_type="company",
        entity_id=new_company.id,
        entity_label_snapshot=new_company.slug,
        changes={
            "slug": new_company.slug,
            "name": new_company.name,
            "trading_name": new_company.trading_name,
            "schema_name": new_company.schema_name,
            "erp_credentials_present": any(
                data.get(field)
                for field in ("erp_server", "erp_database", "erp_user", "erp_password")
            ),
        },
        metadata={"route": "admin_companies", "schema_creation": "requested"},
    )
    await db.commit()
    await db.refresh(new_company)
    
    # Cria os schemas (se Postgres) e tabelas Nativas do SQLModel
    try:
        await create_company_schema(new_company.schema_name)
    except Exception as e:
        import structlog
        structlog.get_logger("admin.companies").warning(
            "admin.create_company_schema_failed", schema_name=new_company.schema_name, error=str(e)
        )
        # Falha silenciosamente mas loga, pois pode ser SQLite local
        
    return new_company

@router.post("/{company_id}/users")
async def assign_user_to_company(
    company_id: int,
    request: Request,
    user_id: str = Body(..., embed=True),
    role: str = Body("Admin", embed=True),
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(RequirePermission(PermissionsRegistry.PAGE_SYSTEM_SETTINGS, "can_edit")),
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
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="user",
        actor_id=actor.get("id"),
        actor_name_snapshot=actor.get("name"),
        action="organization.access_granted",
        entity_type="user_company",
        entity_id=f"{user_id}:{company_id}",
        entity_label_snapshot=user_id,
        changes={"user_id": user_id, "company_id": company_id, "role": role},
        metadata={"route": "admin_companies"},
    )
    await db.commit()
    return {"message": "Usuário vinculado com sucesso"}
