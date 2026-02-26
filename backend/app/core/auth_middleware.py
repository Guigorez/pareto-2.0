from fastapi import Request, HTTPException
import urllib.parse
import time
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse
from sqlalchemy import text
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

        public_paths = ["/docs", "/redoc", "/openapi.json", "/api/v1/auth", "/api/v1/health", "/api/v1/status"]
        if any(request.url.path.startswith(path) for path in public_paths):
            return await call_next(request)

        # print(f"[AUTH_DEBUG] Request path: {request.url.path}")
        session_token = request.cookies.get("better-auth.session_token")
        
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
                    print(f"[AUTH_MIDDLEWARE] Sessão não encontrada.")
                    return self.add_cors_headers(JSONResponse(
                        status_code=401,
                        content={"detail": "Sessão inválida ou expirada."},
                    ))

                request.state.user = dict(user._mapping)

        except Exception as e:
            print(f"[AUTH_MIDDLEWARE] ERRO FATAL: {type(e).__name__}: {str(e)}")
            # SECURITY: Do not leak exception details to client
            return self.add_cors_headers(JSONResponse(
                status_code=500,
                content={"detail": "Erro interno ao validar autenticação"},
            ))

        response = await call_next(request)
        # Se a resposta for um erro gerado depois do middleware (ex: no endpoint), 
        # garantimos que ela tenha CORS também caso tenha sido interceptada por nós
        return response
