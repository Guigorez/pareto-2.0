from typing import AsyncGenerator, Generator

from fastapi import HTTPException, Request, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session, select

from app.core.database import get_tenant_session
from app.core.permissions import PERMISSION_ALIASES


async def get_tenant_db(request: Request) -> AsyncGenerator[AsyncSession, None]:
    """
    FastAPI Dependency to get an AsyncSession bound to the current user's active company.
    """
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")

    schema_name = company.get("schema_name") or "public"

    async for session in get_tenant_session(schema_name):
        yield session


def get_tenant_db_sync(request: Request) -> Generator[Session, None, None]:
    """
    FastAPI Dependency to get a synchronous Session bound to the current user's active company.
    Used for legacy synchronous routes that haven't been migrated to async yet.
    """
    from app.core.database import _sync_engine
    from app.core.config import settings

    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")

    schema_name = company.get("schema_name") or "public"

    with Session(_sync_engine) as session:
        try:
            if settings.DATABASE_URL.startswith("postgresql") and schema_name and schema_name != "public":
                from sqlalchemy import text
                session.execute(text(f"SET search_path TO {schema_name}, public"))
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise


def get_erp_connection(request: Request) -> dict:
    """
    FastAPI Dependency to get the ERP connection config for the active company.
    Returns a dictionary to be used by read_erp_polars.
    """
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=400, detail="Contexto de empresa necessário para conexão ERP.")
    
    return {
        "server": company.get("erp_server"),
        "database": company.get("erp_database"),
        "user": company.get("erp_user"),
        "password": company.get("erp_password"),
        "driver": company.get("erp_driver", "ODBC Driver 17 for SQL Server")
    }

def get_current_user(request: Request) -> dict:
    user = getattr(request.state, "user", None)
    if not user:
        raise HTTPException(status_code=401, detail="Não autenticado.")
    return user


async def resolve_task_actor(request: Request, db: AsyncSession) -> dict:
    """Resolve the authoritative task actor from authenticated server context.

    Task routes historically accepted ``X-User-*`` headers from the browser.
    Those headers are useful only as legacy client metadata and must not decide
    authorization.  This helper derives the identity from ``CompanyMiddleware``
    and loads the user's role and teams from the database instead.
    """
    user = get_current_user(request)
    company = getattr(request.state, "company", None)
    if not company or not company.get("id"):
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")

    actor_id = user.get("id")
    if not actor_id:
        raise HTTPException(status_code=401, detail="Identidade do usuário não fornecida.")

    role_name = user.get("role")
    role_id = user.get("role_id")
    if not role_name and role_id:
        from app.modules.auth.models import Role

        role_result = await db.execute(select(Role.name).where(Role.id == role_id))
        role_name = role_result.scalar_one_or_none()

    normalized_role = str(role_name or "user").strip().lower()
    if user.get("is_superuser"):
        normalized_role = "admin"
    elif normalized_role in {"admin", "administrator", "administrador"}:
        # Legacy role names remain readable for old screens, but must not
        # grant the new unrestricted bypass.  Real authority now comes from
        # the explicit superuser identity or the organization resolver.
        normalized_role = "user"

    from app.modules.auth.models import TeamCompany, TeamMember
    from app.modules.organization.access_service import resolve_effective_access

    team_result = await db.execute(
        select(TeamMember.team_id)
        .join(TeamCompany, TeamCompany.team_id == TeamMember.team_id)
        .where(
            TeamMember.user_id == actor_id,
            TeamCompany.company_id == company["id"],
        )
    )
    team_ids = [str(team_id) for team_id in team_result.scalars().all()]

    organization_access = await resolve_effective_access(
        db,
        company_id=int(company["id"]),
        user_id=str(actor_id),
        legacy_is_admin=bool(user.get("is_superuser")),
    )
    team_ids = sorted(set(team_ids).union(organization_access.team_ids))

    return {
        "id": str(actor_id),
        "role": normalized_role,
        "team_ids": team_ids,
        "is_superuser": bool(user.get("is_superuser")),
        "organization_access": organization_access,
    }

class RequirePermission:
    """
    Dependency to enforce RBAC permissions on routes.
    Usage: @router.get("/data", dependencies=[Depends(RequirePermission("Financeiro / Fluxo de Caixa", "can_view"))])
    """
    def __init__(self, resource: str, action: str = "can_view"):
        self.resource = resource
        self.action = action

    def __call__(self, user: dict = Depends(get_current_user)):
        user_role = str(user.get("role", "")).strip().lower()
        if user.get("is_superuser") or user_role in {"admin", "administrator", "administrador"}:
            return user

        accepted_resources = {
            self.resource,
            *PERMISSION_ALIASES.get(self.resource, ()),
        }
        permissions = user.get("permissions", [])
        for perm in permissions:
            if perm.get("resource") in accepted_resources and perm.get(self.action):
                return user
                
        raise HTTPException(
            status_code=403,
            detail=f"Permissão negada. Acesso '{self.action}' no recurso '{self.resource}' é necessário."
        )
