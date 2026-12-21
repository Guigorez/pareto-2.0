
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db, create_company_schema, validate_schema_name
from app.core.company import Company, UserCompany
from app.core.dependencies import RequirePermission
from app.core.permissions import PermissionsRegistry
from app.core.superuser import is_explicit_superuser_email
from app.modules.audit.service import record_audit_event

router = APIRouter()


class CompanySafeResponse(BaseModel):
    id: int
    slug: str
    name: str
    trading_name: Optional[str] = None
    erp_server: Optional[str] = None
    erp_database: Optional[str] = None
    erp_user: Optional[str] = None
    erp_driver: Optional[str] = None
    schema_name: str
    is_active: bool
    created_at: Optional[datetime] = None


def _require_explicit_superuser(user: dict) -> None:
    if not (bool(user.get("is_superuser")) or is_explicit_superuser_email(user.get("email"))):
        raise HTTPException(403, "Apenas superusuários podem executar esta ação.")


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
    _require_explicit_superuser(actor)
    slug = data.get("slug")
    if not isinstance(slug, str) or not slug.strip():
        raise HTTPException(400, "Slug é obrigatório")
    slug = slug.strip()

    try:
        schema_name = validate_schema_name(f"company_{slug}")
    except ValueError:
        # Preserve legacy human-friendly slugs with hyphens while still
        # guaranteeing the generated PostgreSQL identifier is safe.
        if not slug[0].isalnum() or not all(ch.isalnum() or ch in {"-", "_"} for ch in slug):
            raise HTTPException(400, "Slug inválido")
        schema_name = validate_schema_name(f"company_{slug.replace('-', '_')}")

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
        schema_name=schema_name,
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
        
    return CompanySafeResponse(
        id=new_company.id,
        slug=new_company.slug,
        name=new_company.name,
        trading_name=new_company.trading_name,
        erp_server=new_company.erp_server,
        erp_database=new_company.erp_database,
        erp_user=new_company.erp_user,
        erp_driver=new_company.erp_driver,
        schema_name=new_company.schema_name,
        is_active=new_company.is_active,
        created_at=new_company.created_at,
    )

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
    _require_explicit_superuser(actor)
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
