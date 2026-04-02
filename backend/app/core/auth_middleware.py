from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from sqlalchemy import select
import os
import jwt
from jwt import PyJWKClient
from app.core.database import async_session_factory as SessionLocal
from app.core.company import Company
from app.core.context import company_context
from app.core.config import settings

# A chave publica do Clerk da Vercel
DEFAULT_JWKS = "https://moving-katydid-89.clerk.accounts.dev/.well-known/jwks.json"
JWKS_URL = os.environ.get("CLERK_JWKS_URL", DEFAULT_JWKS)
jwks_client = PyJWKClient(JWKS_URL)

class CompanyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # 1. Bypass para rotas públicas, health e cron (que tem auth própria)
        if (
            request.url.path.startswith("/api/v1/health") or 
            request.url.path.startswith("/api/v1/cron") or 
            request.url.path in ["/health", "/"]
        ):
            return await call_next(request)

        # 2. Extrair e validar Token JWT do Clerk
        auth_header = request.headers.get("Authorization")
        
        # Bypass de desenvolvimento se não houver header
        if settings.ENV == "development" and (not auth_header or not auth_header.startswith("Bearer ")):
            print("[Auth] Modo desenvolvimento detectado - Ignorando autenticação Clerk (sem token)")
            request.state.user = {
                "id": "dev_user_fixed_id",
                "real_clerk_id": "user_dev_clerk_id", 
                "email": "dev@pareto.io", 
                "name": "Desenvolvedor Local",
                "role": "admin" 
            }
        elif not auth_header or not auth_header.startswith("Bearer "):
            return JSONResponse(status_code=401, content={"detail": "Não autorizado. Token de autenticação ausente."})
        else:
            token = auth_header.split(" ")[1]
            try:
                signing_key = jwks_client.get_signing_key_from_jwt(token)
                payload = jwt.decode(
                    token,
                    signing_key.key,
                    algorithms=["RS256"],
                    options={"verify_aud": False},
                    leeway=60
                )
                
                # Clerk user ID é o "sub"
                user_id = payload.get("sub")
                email = payload.get("email")
                name = payload.get("name") or payload.get("preferred_username", "Usuário")

                # Buscar o ID real do usuário no banco pelo e-mail
                real_user_id = "dev_user_fixed_id" # Fallback
                async with SessionLocal() as db:
                    from sqlalchemy import text
                    stmt = text("SELECT id, name FROM \"user\" WHERE email = :email")
                    result = await db.execute(stmt, {"email": email})
                    row = result.fetchone()
                    if row:
                        real_user_id = row[0]
                        # Se o nome no banco for nulo ou genérico, usar o do Clerk
                        if not row[1] or row[1] == "Usuário":
                            update_stmt = text("UPDATE \"user\" SET name = :name WHERE id = :id")
                            await db.execute(update_stmt, {"name": name, "id": real_user_id})
                            await db.commit()

                request.state.user = {
                    "id": real_user_id,
                    "real_clerk_id": user_id, 
                    "email": email, 
                    "name": name,
                    "role": "admin" 
                }
            except Exception as e:
                if settings.ENV == "development":
                    print(f"[Auth] Erro ao validar token em dev: {e}. Usando fallback dev_user.")
                    request.state.user = {
                        "id": "dev_user_fixed_id",
                        "real_clerk_id": "user_dev_clerk_id", 
                        "email": "dev@pareto.io", 
                        "name": "Desenvolvedor Local (Fallback)",
                        "role": "admin" 
                    }
                else:
                    print(f"[Auth] Erro ao validar token: {e}")
                    return JSONResponse(status_code=401, content={"detail": f"Não autorizado. Erro na validação: {str(e)}"})

        # 3. Identificar empresa pelo Header (x-company-slug)
        company_slug = request.headers.get("x-company-slug")
        company_data = None
        
        try:
            async with SessionLocal() as db:
                if company_slug:
                    # Busca empresa específica pelo slug, ignorando vinculo com usuario
                    query = (
                        select(Company)
                        .where(Company.slug == company_slug)
                        .where(Company.is_active == True)
                    )
                    result = await db.execute(query)
                    company_data = result.scalar_one_or_none()
                
                # Fallback: pegar qualquer empresa ativa como default se não passar slug
                if not company_data:
                    query = select(Company).where(Company.is_active == True).limit(1)
                    result = await db.execute(query)
                    company_data = result.scalar_one_or_none()

                if company_data:
                    company_dict = {
                        "id": company_data.id,
                        "slug": company_data.slug,
                        "name": company_data.name,
                        "trading_name": company_data.trading_name,
                        "schema_name": getattr(company_data, "schema_name", "public") or "public",
                    }
                    request.state.company = company_dict
                    
                    try:
                        loop = __import__('asyncio').get_running_loop()
                        if company_dict:
                            company_context.set(company_dict)
                    except RuntimeError:
                        if company_dict:
                            company_context.set(company_dict)
                else:
                    request.state.company = None
                    
        except Exception as e:
            print(f"[CompanyMiddleware] Erro ao buscar empresa: {e}")
            request.state.company = None

        return await call_next(request)
