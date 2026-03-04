import time
import urllib.parse

from fastapi import Request
from sqlalchemy import text
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.core.database import async_engine


class BetterAuthMiddleware(BaseHTTPMiddleware):
    def add_cors_headers(self, response: JSONResponse):
        response.headers["Access-Control-Allow-Origin"] = "http://localhost:3000"
        response.headers["Access-Control-Allow-Credentials"] = "true"
        response.headers["Access-Control-Allow-Methods"] = "*"
        response.headers["Access-Control-Allow-Headers"] = "*"
        return response

    async def dispatch(self, request: Request, call_next):
        if request.method == "OPTIONS":
            return await call_next(request)

        public_paths = ["/docs", "/redoc", "/openapi.json", "/api/v1/health", "/api/v1/status"]
        if any(request.url.path.startswith(path) for path in public_paths):
            return await call_next(request)

        # print(f"[AUTH_DEBUG] Request path: {request.url.path}")
        session_token = request.cookies.get("better-auth.session_token")
        
        if not session_token:
            auth_header = request.headers.get("Authorization")
            if auth_header and auth_header.startswith("Bearer "):
                session_token = auth_header.replace("Bearer ", "")
                
        if session_token:
            if "." in session_token:
                session_token = session_token.split(".")[0]
            session_token = urllib.parse.unquote(session_token)
        
        if not session_token:
            request.state.user = None
            if request.url.path.startswith("/api/v1") and not request.url.path.startswith("/api/v1/public"):
                 return self.add_cors_headers(JSONResponse(
                    status_code=401,
                    content={"detail": "Não autenticado. Cookie de sessão ausente."},
                ))
            return await call_next(request)

        try:
            async with async_engine.connect() as conn:
                query = text("""
                    SELECT u.id, u.email, u.name, u.role
                    FROM user u
                    JOIN session s ON s.userId = u.id
                    WHERE s.token = :token AND s.expiresAt > :now
                """)
                
                now_ms = int(time.time() * 1000)
                result = await conn.execute(query, {"token": session_token, "now": now_ms})
                user = result.fetchone()

                if not user:
                    print("[AUTH_MIDDLEWARE] Sessão não encontrada.")
                    return self.add_cors_headers(JSONResponse(
                        status_code=401,
                        content={"detail": "Sessão inválida ou expirada."},
                    ))

                request.state.user = dict(user._mapping)

                # Find the active company for the context
                company_slug = request.headers.get("x-company-slug")
                if company_slug:
                    company_query = text("""
                        SELECT c.id, c.slug, c.name, c.erp_server, c.erp_database, c.erp_user, c.erp_password, c.erp_driver, c.schema_name, uc.role as company_role
                        FROM companies c
                        JOIN user_companies uc ON uc.company_id = c.id
                        WHERE uc.user_id = :user_id AND c.slug = :slug AND c.is_active = true
                    """)
                    company_result = await conn.execute(company_query, {"user_id": user.id, "slug": company_slug})
                else:
                    company_query = text("""
                        SELECT c.id, c.slug, c.name, c.erp_server, c.erp_database, c.erp_user, c.erp_password, c.erp_driver, c.schema_name, uc.role as company_role
                        FROM companies c
                        JOIN user_companies uc ON uc.company_id = c.id
                        WHERE uc.user_id = :user_id AND c.is_active = true
                        ORDER BY uc.is_default DESC, c.id ASC
                        LIMIT 1
                    """)
                    company_result = await conn.execute(company_query, {"user_id": user.id})
                
                company = company_result.fetchone()
                
                company_dict = dict(company._mapping) if company else None
                request.state.company = company_dict
                
                from app.core.context import company_context
                company_context.set(company_dict)

        except Exception as e:
            print(f"[AUTH_MIDDLEWARE] ERRO FATAL: {type(e).__name__}: {str(e)}")
            return self.add_cors_headers(JSONResponse(
                status_code=500,
                content={"detail": f"Erro interno ao validar autenticação: {str(e)}"},
            ))

        response = await call_next(request)
        # Se a resposta for um erro gerado depois do middleware (ex: no endpoint), 
        # garantimos que ela tenha CORS também caso tenha sido interceptada por nós
        return response
