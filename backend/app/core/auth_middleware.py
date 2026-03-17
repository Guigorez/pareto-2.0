from datetime import datetime
from fastapi import Request
from sqlalchemy import text
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.core.database import async_session_factory
from app.core.context import company_context

class BetterAuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if request.method == "OPTIONS":
            return await call_next(request)

        # 1. Bypass para rotas públicas
        public_paths = ["/docs", "/redoc", "/openapi.json", "/api/v1/health", "/api/v1/status"]
        if any(request.url.path.startswith(path) for path in public_paths):
            return await call_next(request)

        # 2. Extrair token de sessão
        session_token = request.cookies.get("better-auth.session_token")
        if not session_token:
            auth_header = request.headers.get("Authorization")
            if auth_header and auth_header.startswith("Bearer "):
                session_token = auth_header.replace("Bearer ", "")
        
        if session_token:
            if "." in session_token:
                session_token = session_token.split(".")[0]
            
            try:
                async with async_session_factory() as session:
                    # 3. Validar sessão no banco
                    query = text("""
                        SELECT u.id, u.email, u.name, u.role
                        FROM "user" u
                        JOIN session s ON s."userId" = u.id
                        WHERE s.token = :token AND s."expiresAt" > :now
                    """)
                    
                    result = await session.execute(query, {"token": session_token, "now": datetime.utcnow()})
                    user = result.mappings().first()
                    
                    if user:
                        # 4. Injetar usuário no estado do request
                        user_data = dict(user)
                        request.state.user = user_data

                        # 5. Resolver empresa ativa
                        company_slug = request.headers.get("x-company-slug")
                        active_company = None

                        if company_slug:
                            query_company = text("""
                                SELECT c.id, c.name, c.slug, c.schema_name, 
                                       c.erp_server, c.erp_database, c.erp_user, c.erp_password, c.erp_driver,
                                       uc.role
                                FROM companies c
                                JOIN user_companies uc ON uc.company_id = c.id
                                WHERE c.slug = :slug AND uc.user_id = :user_id AND c.is_active = true
                            """)
                            result_company = await session.execute(query_company, {"slug": company_slug, "user_id": user_data["id"]})
                            active_company = result_company.mappings().first()

                        if not active_company:
                            query_fallback = text("""
                                SELECT c.id, c.name, c.slug, c.schema_name,
                                       c.erp_server, c.erp_database, c.erp_user, c.erp_password, c.erp_driver,
                                       uc.role
                                FROM companies c
                                JOIN user_companies uc ON uc.company_id = c.id
                                WHERE uc.user_id = :user_id AND c.is_active = true
                                ORDER BY uc.is_default DESC, c.id ASC
                                LIMIT 1
                            """)
                            result_fallback = await session.execute(query_fallback, {"user_id": user_data["id"]})
                            active_company = result_fallback.mappings().first()

                        if active_company:
                            company_dict = dict(active_company)
                            request.state.company = company_dict
                            company_context.set(company_dict)

            except Exception as e:
                print(f"[AUTH_MIDDLEWARE] Erro ao validar sessão: {e}")
                # Não bloqueamos o request aqui para permitir falha graciosa no endpoint se necessário
                # mas em prod o ideal seria retornar 401 ou 500 se o banco estiver fora
                pass

        return await call_next(request)
