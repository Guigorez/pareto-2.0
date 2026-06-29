from typing import AsyncGenerator, Generator, Any

from fastapi import HTTPException, Request, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session

from app.core.database import get_tenant_session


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
            if settings.DATABASE_URL.startswith("postgresql"):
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

class RequirePermission:
    """
    Dependency to enforce RBAC permissions on routes.
    Usage: @router.get("/data", dependencies=[Depends(RequirePermission("Financeiro / Fluxo de Caixa", "can_view"))])
    """
    def __init__(self, resource: str, action: str = "can_view"):
        self.resource = resource
        self.action = action

    def __call__(self, user: dict = Depends(get_current_user)):
        if user.get("is_superuser"):
            return user
            
        permissions = user.get("permissions", [])
        for perm in permissions:
            if perm.get("resource") == self.resource and perm.get(self.action):
                return user
                
        raise HTTPException(
            status_code=403,
            detail=f"Permissão negada. Acesso '{self.action}' no recurso '{self.resource}' é necessário."
        )
