from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from sqlalchemy import exists, or_, select
import os
import jwt
from jwt import PyJWKClient
from app.core.database import async_session_factory as SessionLocal
from app.core.company import Company, UserCompany
from app.core.context import company_context
from app.core.config import settings
from app.core.time import utcnow
from app.core.superuser import is_explicit_superuser_email
from app.modules.auth.models import TeamCompany, TeamMember

# A chave publica do Clerk da Vercel
DEFAULT_JWKS = "https://moving-katydid-89.clerk.accounts.dev/.well-known/jwks.json"
JWKS_URL = os.environ.get("CLERK_JWKS_URL", DEFAULT_JWKS)
jwks_client = PyJWKClient(JWKS_URL, cache_keys=True)

from typing import Dict, Tuple

# Cache manual na memória RAM para evitar gargalo síncrono no event loop
_cached_signing_key = None

# Cache de Curto Prazo (60 segundos) para evitar N+1 queries no banco de dados a cada requisição
CACHE_TTL = 60
_user_auth_cache: Dict[str, Tuple[float, dict]] = {}
_company_auth_cache: Dict[str, Tuple[float, dict]] = {}

class CompanyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        import time
        start_time = time.time()
        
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
            user_email_header = request.headers.get("X-User-Email")
            if user_email_header:
                async with SessionLocal() as db:
                    from sqlalchemy import text
                    stmt = text('SELECT id, name, nickname, image FROM "user" WHERE email = :email')
                    result = await db.execute(stmt, {"email": user_email_header})
                    row = result.fetchone()
                    if row:
                        request.state.user = {
                            "id": row[0],
                            "real_clerk_id": f"dev_{row[0]}",
                            "email": user_email_header,
                            "name": row[1] or "Usuário",
                            "nickname": row[2],
                            "image": row[3],
                            "avatar_base64": row[3],
                            "is_superuser": True,
                        }
                    else:
                        request.state.user = {
                            "id": f"dev_{user_email_header}",
                            "real_clerk_id": f"dev_{user_email_header}",
                            "email": user_email_header,
                            "name": user_email_header.split("@")[0],
                            "is_superuser": True,
                        }
            else:
                request.state.user = {
                    "id": "dev_user_fixed_id",
                    "real_clerk_id": "user_dev_clerk_id", 
                    "email": "dev@pareto.io", 
                    "name": "Desenvolvedor Local",
                    "role": "admin",
                    "is_superuser": True,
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
                
                user_id = payload.get("sub")
                email = payload.get("email") or request.headers.get("X-User-Email")
                name = payload.get("name") or "Usuário"
                explicit_admin = is_explicit_superuser_email(email)

                # Buscar o ID real do usuário no banco pelo e-mail
                # Verifica se o usuário está no Cache
                current_time = time.time()
                cached_user_entry = _user_auth_cache.get(email)
                
                user_nickname = None
                user_image = None

                if cached_user_entry and (current_time - cached_user_entry[0]) < CACHE_TTL:
                    # Usa os dados da memória RAM instantaneamente
                    cached_user = cached_user_entry[1]
                    real_user_id = cached_user["id"]
                    user_nickname = cached_user.get("nickname")
                    user_image = cached_user.get("image")
                else:
                    # Vai até o Banco de Dados (Cloud) se não tiver no cache ou se expirou
                    async with SessionLocal() as db:
                        from sqlalchemy import text
                        # The legacy user.role_id column was retired. The
                        # organization access resolver is the only source of
                        # authorization data now.
                        stmt = text('SELECT id, name, nickname, image FROM "user" WHERE email = :email')
                        result = await db.execute(stmt, {"email": email})
                        row = result.fetchone()
                        if row:
                            real_user_id = row[0]
                            db_name = row[1]
                            user_nickname = row[2]
                            user_image = row[3]
                            if not db_name or db_name == "Usuário":
                                update_stmt = text("UPDATE \"user\" SET name = :name WHERE id = :id")
                                await db.execute(update_stmt, {"name": name, "id": real_user_id})
                                await db.commit()
                            elif db_name and name == "Usuário":
                                name = db_name
                            
                        else:
                            import uuid
                            from datetime import datetime
                            new_id = str(uuid.uuid4())
                            now = utcnow()
                            insert_stmt = text("""
                                INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
                                VALUES (:id, :name, :email, :emailVerified, :createdAt, :updatedAt)
                            """)
                            await db.execute(insert_stmt, {
                                "id": new_id,
                                "name": name,
                                "email": email,
                                "emailVerified": True,
                                "createdAt": now,
                                "updatedAt": now
                            })
                            await db.commit()
                            real_user_id = new_id
                            
                    # Salva no Cache para as próximas requisições
                    _user_auth_cache[email] = (current_time, {
                        "id": real_user_id,
                        "name": name,
                        "nickname": user_nickname,
                        "image": user_image,
                    })

                # Only the explicit administrator identity is a technical
                # superuser. Other capabilities are resolved from the
                # organization access model by the endpoint guard.
                is_superuser = explicit_admin

                request.state.user = {
                    "id": real_user_id,
                    "real_clerk_id": user_id, 
                    "email": email, 
                    "name": name,
                    "nickname": user_nickname,
                    "image": user_image,
                    "avatar_base64": user_image,
                    "is_superuser": is_superuser,
                }
            except Exception as e:
                if settings.ENV == "development":
                    print(f"[Auth] Erro ao validar token em dev: {e}. Usando fallback dev_user.")
                    request.state.user = {
                        "id": "dev_user_fixed_id",
                        "real_clerk_id": "user_dev_clerk_id", 
                        "email": "dev@pareto.io", 
                        "name": "Desenvolvedor Local (Fallback)",
                        "role": "admin",
                        "is_superuser": True,
                    }
                else:
                    print(f"[Auth] Erro ao validar token: {type(e).__name__}")
                    return JSONResponse(status_code=401, content={"detail": "Não autorizado. Falha na validação do token."})

        # 3. Identificar e autorizar a empresa pelo Header (x-company-slug)
        company_slug = request.headers.get("x-company-slug")
        user = request.state.user
        user_id = user.get("id")
        is_superuser = bool(user.get("is_superuser"))
        cache_key = f"{user_id}:{company_slug or 'default_company'}"
        company_dict = None

        try:
            current_time = time.time()
            cached_company_entry = _company_auth_cache.get(cache_key)

            if cached_company_entry and (current_time - cached_company_entry[0]) < CACHE_TTL:
                company_dict = cached_company_entry[1]
            else:
                async with SessionLocal() as db:
                    query = select(Company).where(Company.is_active == True)
                    if company_slug:
                        query = query.where(Company.slug == company_slug)

                    if not is_superuser:
                        direct_access = exists(
                            select(1)
                            .select_from(UserCompany)
                            .where(
                                UserCompany.user_id == user_id,
                                UserCompany.company_id == Company.id,
                            )
                        )
                        team_access = exists(
                            select(1)
                            .select_from(TeamCompany)
                            .join(TeamMember, TeamMember.team_id == TeamCompany.team_id)
                            .where(
                                TeamCompany.company_id == Company.id,
                                TeamMember.user_id == user_id,
                            )
                        )
                        query = query.where(or_(direct_access, team_access))

                    result = await db.execute(query.order_by(Company.name).limit(1))
                    company_data = result.scalar_one_or_none()

                    if company_data:
                        company_dict = {
                            "id": company_data.id,
                            "slug": company_data.slug,
                            "name": company_data.name,
                            "trading_name": company_data.trading_name,
                            "schema_name": getattr(company_data, "schema_name", "public") or "public",
                            "erp_server": getattr(company_data, "erp_server", None),
                            "erp_database": getattr(company_data, "erp_database", None),
                            "erp_user": getattr(company_data, "erp_user", None),
                            "erp_password": getattr(company_data, "erp_password", None),
                        }

                _company_auth_cache[cache_key] = (current_time, company_dict)

            if not company_dict:
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Empresa não encontrada ou não autorizada."},
                )
        except Exception as e:
            print(f"[CompanyMiddleware] Erro ao buscar empresa: {e}")
            return JSONResponse(
                status_code=503,
                content={"detail": "Não foi possível carregar o contexto da empresa."},
            )

        request.state.company = company_dict
        context_token = company_context.set(company_dict)
        try:
            response = await call_next(request)
            return response
        finally:
            company_context.reset(context_token)

            end_time = time.time()
            print(f"[Performance] Requisição {request.method} {request.url.path} levou {(end_time - start_time) * 1000:.2f} ms")
