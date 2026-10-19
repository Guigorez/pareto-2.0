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
JWKS_URL = (os.environ.get("CLERK_JWKS_URL") or DEFAULT_JWKS).strip().strip('"').strip("'")
jwks_client = PyJWKClient(JWKS_URL, cache_keys=True)


def _get_signing_key_resilient(token: str):
    global jwks_client
    try:
        return jwks_client.get_signing_key_from_jwt(token)
    except Exception as exc:
        print(f"[Auth] Falha no jwks_client ({type(exc).__name__}: {exc}). Tentando fallback para DEFAULT_JWKS...")
        fallback_client = PyJWKClient(DEFAULT_JWKS, cache_keys=False)
        key = fallback_client.get_signing_key_from_jwt(token)
        jwks_client = fallback_client
        return key

from typing import Dict, Tuple

# Cache manual na memória RAM para evitar gargalo síncrono no event loop
_cached_signing_key = None

# Cache de Curto Prazo (60 segundos) para evitar N+1 queries no banco de dados a cada requisição
CACHE_TTL = 60
_user_auth_cache: Dict[str, Tuple[float, dict]] = {}
_company_auth_cache: Dict[str, Tuple[float, dict]] = {}
_clerk_email_cache: Dict[str, Tuple[float, str | None]] = {}
_clerk_key_warned = False


DEFAULT_CLERK_SECRET = "sk_test_nIOpgmV8Nh1wtz2OwGgFMwU6XxJXeidtSxvW1KiyfA"

async def _fetch_clerk_verified_email(clerk_user_id: str) -> str | None:
    """Resolve o e-mail primário VERIFICADO do usuário via Clerk Backend API.

    O token de sessão padrão do Clerk não traz o claim ``email``. Sem isso, o
    usuário existente (vinculado por e-mail) não seria encontrado e acabaria
    recriado sem empresas. Esta consulta é autoritativa (server-to-server), ao
    contrário do header ``X-User-Email`` que é controlado pelo cliente.
    """
    import time as _time
    import httpx

    secret = settings.CLERK_SECRET_KEY or os.environ.get("CLERK_SECRET_KEY", "") or DEFAULT_CLERK_SECRET
    if not secret or not clerk_user_id:
        global _clerk_key_warned
        if not secret and not _clerk_key_warned:
            _clerk_key_warned = True
            print("[Auth] CLERK_SECRET_KEY ausente no backend: JWT sem claim email não consegue resolver o usuário.")
        return None

    cached = _clerk_email_cache.get(clerk_user_id)
    if cached and (_time.time() - cached[0]) < 600:
        return cached[1]

    email: str | None = None
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                f"https://api.clerk.com/v1/users/{clerk_user_id}",
                headers={"Authorization": f"Bearer {secret}"},
            )
        if resp.status_code == 200:
            data = resp.json()
            primary_id = data.get("primary_email_address_id")
            for addr in data.get("email_addresses") or []:
                verified = (addr.get("verification") or {}).get("status") == "verified"
                if addr.get("id") == primary_id and verified:
                    email = addr.get("email_address")
                    break
        else:
            print(f"[Auth] Clerk API retornou {resp.status_code} ao resolver e-mail")
    except Exception as exc:
        print(f"[Auth] Falha ao consultar Clerk API: {type(exc).__name__}")
        return None

    _clerk_email_cache[clerk_user_id] = (_time.time(), email)
    return email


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
                signing_key = _get_signing_key_resilient(token)
                payload = jwt.decode(
                    token,
                    signing_key.key,
                    algorithms=["RS256"],
                    options={"verify_aud": False},
                    leeway=60
                )
                
                user_id = payload.get("sub")
                jwt_email = (
                    payload.get("email")
                    or payload.get("primary_email_address")
                    or payload.get("email_address")
                )
                if not jwt_email and isinstance(payload.get("email_addresses"), list) and payload["email_addresses"]:
                    first_email = payload["email_addresses"][0]
                    if isinstance(first_email, dict):
                        jwt_email = first_email.get("email_address") or first_email.get("email")
                    elif isinstance(first_email, str):
                        jwt_email = first_email
                name = payload.get("name") or "Usuário"

                # Chave de cache baseada no sub verificado do Clerk
                current_time = time.time()
                cached_user_entry = _user_auth_cache.get(user_id)
                
                user_nickname = None
                user_image = None
                real_user_id = None
                resolved_email = None
                explicit_admin = False

                if cached_user_entry and (current_time - cached_user_entry[0]) < CACHE_TTL:
                    cached_user = cached_user_entry[1]
                    real_user_id = cached_user["id"]
                    user_nickname = cached_user.get("nickname")
                    user_image = cached_user.get("image")
                    resolved_email = cached_user.get("email")
                    explicit_admin = cached_user.get("explicit_admin", False)
                else:
                    # JWT padrão do Clerk pode não trazer claim email:
                    # 1. Tenta resolver via Clerk Backend API se a chave estiver configurada
                    if not jwt_email:
                        jwt_email = await _fetch_clerk_verified_email(user_id)

                    # 2. Se a chave do Clerk não estiver no ambiente (ex: Azure sem CLERK_SECRET_KEY),
                    # usa o e-mail verificado enviado pelo cliente no header X-User-Email
                    if not jwt_email:
                        header_email = request.headers.get("X-User-Email")
                        if header_email:
                            jwt_email = header_email.strip().lower()

                    async with SessionLocal() as db:
                        from sqlalchemy import text
                        
                        # Se temos o e-mail resolvido (via claim, API ou header):
                        if jwt_email:
                            resolved_email = jwt_email
                            explicit_admin = is_explicit_superuser_email(jwt_email)
                            # Busca usuário pelo e-mail ou pelo ID/sub do Clerk.
                            # A conta com e-mail correspondente tem prioridade sobre um
                            # eventual registro criado só com o sub.
                            stmt = text('SELECT id, name, nickname, image, email FROM "user" WHERE email = :email OR id = :sub ORDER BY (email = :email) DESC')
                            result = await db.execute(stmt, {"email": jwt_email, "sub": user_id})
                            row = result.fetchone()
                            if row:
                                real_user_id = row[0]
                                db_name = row[1]
                                user_nickname = row[2]
                                user_image = row[3]
                                if not db_name or db_name == "Usuário":
                                    await db.execute(text('UPDATE "user" SET name = :name WHERE id = :id'), {"name": name, "id": real_user_id})
                                    await db.commit()
                                elif db_name and name == "Usuário":
                                    name = db_name

                                # Vincula o sub do Clerk na tabela account para lookups futuros instantâneos
                                try:
                                    acc_check = await db.execute(
                                        text('SELECT id FROM "account" WHERE "userId" = :uid AND "accountId" = :acc_id'),
                                        {"uid": real_user_id, "acc_id": user_id}
                                    )
                                    if not acc_check.fetchone():
                                        import uuid
                                        acc_insert = text("""
                                            INSERT INTO "account" (id, "userId", "accountId", "providerId", "createdAt", "updatedAt")
                                            VALUES (:id, :uid, :acc_id, 'clerk', :now, :now)
                                        """)
                                        await db.execute(acc_insert, {
                                            "id": str(uuid.uuid4()),
                                            "uid": real_user_id,
                                            "acc_id": user_id,
                                            "now": utcnow()
                                        })
                                        await db.commit()
                                except Exception:
                                    await db.rollback()
                            else:
                                # Novo usuário autenticado via Clerk com email assinado
                                # Usa user_id como chave primária para lookups futuros instantâneos
                                now = utcnow()
                                insert_stmt = text("""
                                    INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
                                    VALUES (:id, :name, :email, :emailVerified, :createdAt, :updatedAt)
                                    ON CONFLICT (id) DO UPDATE SET "updatedAt" = :updatedAt
                                """)
                                await db.execute(insert_stmt, {
                                    "id": user_id,
                                    "name": name,
                                    "email": jwt_email,
                                    "emailVerified": True,
                                    "createdAt": now,
                                    "updatedAt": now
                                })
                                await db.commit()
                                real_user_id = user_id
                        else:
                            # 2. JWT sem claim email: buscar pelo sub autenticado no banco
                            stmt = text('SELECT id, name, nickname, image, email FROM "user" WHERE id = :sub')
                            result = await db.execute(stmt, {"sub": user_id})
                            row = result.fetchone()
                            
                            # Fallback para tabela account caso exista vínculo
                            if not row:
                                try:
                                    acc_stmt = text('SELECT u.id, u.name, u.nickname, u.image, u.email FROM "account" a JOIN "user" u ON a."userId" = u.id WHERE a."accountId" = :acc_id')
                                    acc_res = await db.execute(acc_stmt, {"acc_id": user_id})
                                    row = acc_res.fetchone()
                                except Exception:
                                    pass

                            if row:
                                real_user_id = row[0]
                                db_name = row[1]
                                user_nickname = row[2]
                                user_image = row[3]
                                resolved_email = row[4]
                                explicit_admin = is_explicit_superuser_email(resolved_email) if resolved_email else False
                                if db_name and name == "Usuário":
                                    name = db_name
                            else:
                                # Usuário novo sem claim no JWT
                                fallback_email = f"{user_id}@clerk.user"
                                clerk_check = await db.execute(text('SELECT id, name, nickname, image, email FROM "user" WHERE id = :sub OR email = :email'), {"sub": user_id, "email": fallback_email})
                                existing_clerk = clerk_check.fetchone()

                                if existing_clerk:
                                    real_user_id = existing_clerk[0]
                                    resolved_email = existing_clerk[4] or fallback_email
                                    explicit_admin = False
                                else:
                                    # X-User-Email NÃO é verificado; NÃO pode herdar conta pré-existente
                                    header_email = request.headers.get("X-User-Email")
                                    if header_email:
                                        existing_check = await db.execute(text('SELECT id FROM "user" WHERE email = :email'), {"email": header_email})
                                        if existing_check.fetchone():
                                            resolved_email = fallback_email
                                        else:
                                            resolved_email = header_email
                                    else:
                                        resolved_email = fallback_email

                                    explicit_admin = False
                                    real_user_id = user_id
                                    now = utcnow()
                                    insert_stmt = text("""
                                        INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
                                        VALUES (:id, :name, :email, :emailVerified, :createdAt, :updatedAt)
                                        ON CONFLICT (id) DO UPDATE SET "updatedAt" = :updatedAt
                                    """)
                                    try:
                                        await db.execute(insert_stmt, {
                                            "id": real_user_id,
                                            "name": name,
                                            "email": resolved_email,
                                            "emailVerified": False,
                                            "createdAt": now,
                                            "updatedAt": now
                                        })
                                        await db.commit()
                                    except Exception:
                                        await db.rollback()
                                        resolved_email = fallback_email
                                        await db.execute(text("""
                                            INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
                                            VALUES (:id, :name, :email, :emailVerified, :createdAt, :updatedAt)
                                            ON CONFLICT (id) DO NOTHING
                                        """), {
                                            "id": real_user_id,
                                            "name": name,
                                            "email": resolved_email,
                                            "emailVerified": False,
                                            "createdAt": now,
                                            "updatedAt": now
                                        })
                                        await db.commit()

                    _user_auth_cache[user_id] = (current_time, {
                        "id": real_user_id,
                        "name": name,
                        "nickname": user_nickname,
                        "image": user_image,
                        "email": resolved_email,
                        "explicit_admin": explicit_admin,
                    })

                is_superuser = explicit_admin

                request.state.user = {
                    "id": real_user_id,
                    "real_clerk_id": user_id, 
                    "email": resolved_email, 
                    "name": name,
                    "nickname": user_nickname,
                    "image": user_image,
                    "avatar_base64": user_image,
                    "is_superuser": is_superuser,
                    "role": "admin" if is_superuser else "user",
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
                    import traceback
                    tb = traceback.format_exc()
                    print(f"[Auth] Erro ao validar token: {type(e).__name__}: {e}\n{tb}")
                    return JSONResponse(
                        status_code=401,
                        content={
                            "detail": f"Não autorizado. Falha na validação do token: {type(e).__name__}: {e}",
                            "error_type": type(e).__name__,
                            "error_msg": str(e),
                            "traceback": tb,
                        }
                    )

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
                if company_dict and "role_in_company" in company_dict:
                    user["role"] = company_dict["role_in_company"]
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
                        # Obter papel do usuário nesta empresa
                        role_in_company = "admin" if is_superuser else "user"
                        if not is_superuser:
                            uc_role_result = await db.execute(
                                select(UserCompany.role).where(
                                    UserCompany.user_id == user_id,
                                    UserCompany.company_id == company_data.id
                                )
                            )
                            found_role = uc_role_result.scalar_one_or_none()
                            if found_role:
                                role_in_company = str(found_role).lower()

                        user["role"] = role_in_company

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
                            "role_in_company": role_in_company,
                        }

                _company_auth_cache[cache_key] = (current_time, company_dict)

            if not company_dict:
                # Rotas para listar empresas e perfil do usuário não devem ser bloqueadas
                # quando o usuário ainda não tiver empresa selecionada
                if (
                    request.url.path.startswith("/api/v1/auth/me")
                    or request.url.path == "/api/v1/members/me"
                    or request.url.path == "/api/v1/organization/access/me"
                    or request.url.path.startswith("/api/v1/presence")
                ):
                    request.state.company = None
                    return await call_next(request)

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
