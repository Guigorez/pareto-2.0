from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from sqlalchemy import exists, or_, select, text
import asyncio
from collections import OrderedDict
import os
import jwt
from jwt import PyJWKClient
import structlog
from typing import Tuple

from app.core.database import async_session_factory as SessionLocal
from app.core.company import Company, UserCompany
from app.core.context import company_context
from app.core.config import settings
from app.core.superuser import is_explicit_superuser_email
from app.modules.auth.models import TeamCompany, TeamMember

log = structlog.get_logger("auth_middleware")

# Configuracao JWKS e Emissor do Clerk (fallback apenas fora de producao)
DEFAULT_JWKS = "https://moving-katydid-89.clerk.accounts.dev/.well-known/jwks.json"
DEFAULT_CLERK_ISSUER = "https://moving-katydid-89.clerk.accounts.dev"

_raw_jwks = (settings.CLERK_JWKS_URL or os.environ.get("CLERK_JWKS_URL") or "").strip().strip('"').strip("'")
_raw_issuer = (settings.CLERK_ISSUER or os.environ.get("CLERK_ISSUER") or "").strip().strip('"').strip("'")
if settings.ENV == "production" and (not _raw_jwks or not _raw_issuer):
    raise RuntimeError("CLERK_JWKS_URL and CLERK_ISSUER must be configured in production.")

JWKS_URL = _raw_jwks or DEFAULT_JWKS
CLERK_ISSUER = _raw_issuer or DEFAULT_CLERK_ISSUER
jwks_client = PyJWKClient(JWKS_URL, cache_keys=True, lifespan=300)


def _get_signing_key_resilient(token: str):
    try:
        return jwks_client.get_signing_key_from_jwt(token)
    except Exception as exc:
        if settings.ENV == "production":
            raise
        log.warning("auth.jwks_fallback", error=f"{type(exc).__name__}: {exc}")
        fallback_client = PyJWKClient(DEFAULT_JWKS, cache_keys=True, lifespan=300)
        return fallback_client.get_signing_key_from_jwt(token)


class _BoundedAuthCache(OrderedDict):
    """Dict-compatible bounded LRU cache preventing unbounded memory growth."""

    def __init__(self, maxsize: int = 2000):
        super().__init__()
        self.maxsize = maxsize

    def __getitem__(self, key: str) -> Tuple[float, dict]:
        val = super().__getitem__(key)
        self.move_to_end(key)
        return val

    def get(self, key: str, default=None):
        if key in self:
            self.move_to_end(key)
            return super().__getitem__(key)
        return default

    def __setitem__(self, key: str, value: Tuple[float, dict]) -> None:
        if key in self:
            del self[key]
        elif len(self) >= self.maxsize:
            self.popitem(last=False)
        super().__setitem__(key, value)


# Cache de Curto Prazo (60 segundos) para evitar N+1 queries no banco de dados
CACHE_TTL = 60
_user_auth_cache: _BoundedAuthCache = _BoundedAuthCache(maxsize=2000)
_company_auth_cache: _BoundedAuthCache = _BoundedAuthCache(maxsize=2000)


class CompanyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        import time

        # 1. Bypass para rotas publicas, health, cron e discovery/endpoint MCP (que possuem auth propria)
        if (
            request.url.path.startswith("/api/v1/health") or 
            request.url.path.startswith("/api/v1/cron") or 
            request.url.path in ["/health", "/"] or
            request.url.path == "/mcp" or
            request.url.path.startswith("/mcp/") or
            request.url.path == "/api/v1/bot-query/marketing/export-excel/download" or
            request.url.path.startswith("/api/v1/bot-query/marketing/export-excel/download/") or
            request.url.path.startswith("/.well-known/")
        ):
            return await call_next(request)

        # 2. Extrair e validar Token JWT do Provedor de Identidade
        auth_header = request.headers.get("Authorization")

        if hasattr(request.state, "user") and request.state.user:
            # Identidade ja provida por fixture de teste ou contexto superior
            request.state.user.setdefault("is_oauth_token", False)
            request.state.user.setdefault("oauth_client_id", None)
            request.state.user.setdefault("oauth_scopes", [])
        elif not auth_header or not auth_header.startswith("Bearer "):
            if settings.ENV == "development":
                # Mock fixo de desenvolvimento local (somente quando nenhum token foi enviado)
                request.state.user = {
                    "id": "dev_user_fixed_id",
                    "real_clerk_id": "user_dev_clerk_id", 
                    "email": "dev@pareto.io", 
                    "name": "Desenvolvedor Local",
                    "role": "admin",
                    "is_superuser": True,
                    "is_oauth_token": False,
                    "oauth_client_id": None,
                    "oauth_scopes": [],
                }
            else:
                return JSONResponse(status_code=401, content={"detail": "Nao autorizado. Token de autenticacao ausente."})
        else:
            token = auth_header.split(" ", 1)[1].strip()
            try:
                signing_key = await asyncio.to_thread(_get_signing_key_resilient, token)
                payload = jwt.decode(
                    token,
                    signing_key.key,
                    algorithms=["RS256"],
                    issuer=CLERK_ISSUER,
                    options={"verify_aud": False, "verify_iss": True, "require": ["exp", "iss", "sub"]},
                    leeway=60
                )
            except Exception as e:
                # Falha estrita de token: expirado, assinatura invalida ou emissor nao autorizado
                log.warning("auth.token_rejected", error_type=type(e).__name__)
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Nao autorizado. Token de autenticacao invalido ou expirado."}
                )

            # Validacao explicita e estrita do emissor (iss)
            if payload.get("iss") != CLERK_ISSUER:
                log.warning("auth.untrusted_issuer", issuer=payload.get("iss"))
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Nao autorizado. Emissor do token nao confiavel."}
                )

            user_id = payload.get("sub")
            if not user_id:
                return JSONResponse(status_code=401, content={"detail": "Nao autorizado. Token sem identificador de usuario."})

            is_oauth_token = "client_id" in payload or "scope" in payload
            oauth_client_id: str | None = None
            oauth_scopes: set[str] = set()
            if is_oauth_token:
                raw_client_id = payload.get("client_id")
                if not isinstance(raw_client_id, str) or not raw_client_id.strip():
                    return JSONResponse(
                        status_code=401,
                        content={"detail": "Nao autorizado. Token OAuth sem client_id valido."},
                    )
                oauth_client_id = raw_client_id.strip()

                expected_client_id = os.environ.get("PARETO_MCP_OAUTH_CLIENT_ID", "").strip()
                allow_dynamic_clients = (
                    os.environ.get("PARETO_MCP_OAUTH_ALLOW_DYNAMIC_CLIENTS", "").strip().lower()
                    in {"1", "true", "yes"}
                    or expected_client_id == "*"
                )
                if not allow_dynamic_clients and expected_client_id and oauth_client_id != expected_client_id:
                    return JSONResponse(
                        status_code=401,
                        content={"detail": "Nao autorizado. client_id OAuth nao corresponde ao esperado."},
                    )

                expected_resource = os.environ.get("PARETO_MCP_HTTP_RESOURCE_URL", "").strip().rstrip("/")
                if expected_resource:
                    aud = payload.get("aud")
                    allowed_audiences = {expected_resource, oauth_client_id}
                    if expected_client_id and expected_client_id != "*":
                        allowed_audiences.add(expected_client_id)
                    if aud is None:
                        aud_matches = bool(expected_client_id) or allow_dynamic_clients
                    else:
                        aud_matches = (
                            isinstance(aud, str) and aud.rstrip("/") in allowed_audiences
                        ) or (
                            isinstance(aud, list)
                            and any(isinstance(item, str) and item.rstrip("/") in allowed_audiences for item in aud)
                        )
                    if not aud_matches:
                        return JSONResponse(
                            status_code=401,
                            content={"detail": "Nao autorizado. Audience OAuth invalida."},
                        )

                raw_scope = payload.get("scope")
                if isinstance(raw_scope, str):
                    oauth_scopes = {item.strip() for item in raw_scope.split() if item.strip()}
                elif isinstance(raw_scope, list):
                    oauth_scopes = {str(item).strip() for item in raw_scope if str(item).strip()}

                path = request.url.path
                if path != "/api/v1/bot-query" and not path.startswith("/api/v1/bot-query/"):
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Acesso negado. Token OAuth restrito aos endpoints MCP (/api/v1/bot-query)."},
                    )

                method = request.method.upper()
                if method in {"GET", "HEAD", "OPTIONS"}:
                    if "pareto:read" not in oauth_scopes:
                        return JSONResponse(
                            status_code=403,
                            content={"detail": "Escopo OAuth pareto:read obrigatorio para leitura."},
                        )
                else:
                    if "pareto:write" not in oauth_scopes:
                        return JSONResponse(
                            status_code=403,
                            content={"detail": "Escopo OAuth pareto:write obrigatorio para escrita."},
                        )

                if path != "/api/v1/bot-query/companies" and not (request.headers.get("x-company-slug") or "").strip():
                    return JSONResponse(
                        status_code=400,
                        content={"detail": "x-company-slug explícito é obrigatório."},
                    )

            token_name = payload.get("name") or "Usuário"
            current_time = time.time()
            cached_user_entry = _user_auth_cache.get(user_id)

            real_user_id = None
            resolved_name = token_name
            resolved_nickname = None
            resolved_image = None
            resolved_email = None
            is_superuser = False

            if cached_user_entry and (current_time - cached_user_entry[0]) < CACHE_TTL:
                cached_user = cached_user_entry[1]
                real_user_id = cached_user["id"]
                resolved_name = cached_user.get("name") or resolved_name
                resolved_nickname = cached_user.get("nickname")
                resolved_image = cached_user.get("image")
                resolved_email = cached_user.get("email")
                is_superuser = cached_user.get("is_superuser", False)
            else:
                async with SessionLocal() as db:
                    # Resolucao de identidade autoritativa: busca vinculo explicito na tabela "account"
                    stmt = text('''
                        SELECT u.id, u.name, u.nickname, u.image, u.email
                        FROM "account" a
                        JOIN "user" u ON a."userId" = u.id
                        WHERE a."accountId" = :sub AND a."providerId" = 'clerk'
                    ''')
                    result = await db.execute(stmt, {"sub": user_id})
                    rows = result.fetchall()

                    if len(rows) > 1:
                        # Multiplos vinculos conflitantes: rejeita fail-closed sem escolher conta arbitraria
                        log.warning("auth.conflicting_account_links", sub=user_id, count=len(rows))
                        return JSONResponse(
                            status_code=403,
                            content={"detail": "Acesso nao autorizado. Conta nao provisionada ou nao vinculada ao provedor de autenticacao."}
                        )
                    elif len(rows) == 1:
                        row = rows[0]
                    else:
                        # Fallback estrito somente para correspondencia direta de ID legada
                        stmt_direct = text('SELECT id, name, nickname, image, email FROM "user" WHERE id = :sub')
                        res_direct = await db.execute(stmt_direct, {"sub": user_id})
                        rows_direct = res_direct.fetchall()

                        if len(rows_direct) > 1:
                            log.warning("auth.duplicate_user_ids", sub=user_id, count=len(rows_direct))
                            return JSONResponse(
                                status_code=403,
                                content={"detail": "Acesso nao autorizado. Conta nao provisionada ou nao vinculada ao provedor de autenticacao."}
                            )
                        elif len(rows_direct) == 1:
                            row = rows_direct[0]
                        else:
                            # Falha de resolucao confiavel: rejeita sem fallback inseguro nem auto-provisionamento
                            log.warning("auth.unlinked_account", sub=user_id)
                            return JSONResponse(
                                status_code=403,
                                content={"detail": "Acesso nao autorizado. Conta nao provisionada ou nao vinculada ao provedor de autenticacao."}
                            )

                    real_user_id = row[0]
                    db_name = row[1]
                    resolved_nickname = row[2]
                    resolved_image = row[3]
                    resolved_email = row[4]
                    if db_name and resolved_name == "Usuário":
                        resolved_name = db_name

                    # Superusuario determinado EXCLUSIVAMENTE pelo email registrado no banco local
                    is_superuser = is_explicit_superuser_email(resolved_email) if resolved_email else False

                _user_auth_cache[user_id] = (current_time, {
                    "id": real_user_id,
                    "name": resolved_name,
                    "nickname": resolved_nickname,
                    "image": resolved_image,
                    "email": resolved_email,
                    "is_superuser": is_superuser,
                })

            request.state.user = {
                "id": real_user_id,
                "real_clerk_id": user_id, 
                "email": resolved_email, 
                "name": resolved_name,
                "nickname": resolved_nickname,
                "image": resolved_image,
                "avatar_base64": resolved_image,
                "is_superuser": is_superuser,
                "role": "admin" if is_superuser else "user",
                "is_oauth_token": is_oauth_token,
                "oauth_client_id": oauth_client_id if is_oauth_token else None,
                "oauth_scopes": sorted(oauth_scopes) if is_oauth_token else [],
            }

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
                if (
                    request.url.path.startswith("/api/v1/auth/me")
                    or request.url.path == "/api/v1/members/me"
                    or request.url.path == "/api/v1/organization/access/me"
                    or request.url.path == "/api/v1/bot-query/companies"
                    or request.url.path.startswith("/api/v1/presence")
                ):
                    request.state.company = None
                    return await call_next(request)

                return JSONResponse(
                    status_code=403,
                    content={"detail": "Empresa nao encontrada ou nao autorizada."},
                )
        except Exception:
            log.exception("company_middleware.load_failed")
            return JSONResponse(
                status_code=503,
                content={"detail": "Nao foi possivel carregar o contexto da empresa."},
            )

        request.state.company = company_dict
        context_token = company_context.set(company_dict)
        try:
            response = await call_next(request)
            return response
        finally:
            company_context.reset(context_token)
