from fastapi import Request, HTTPException
import urllib.parse
import time
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse
from sqlalchemy import text
from app.core.database import async_engine

class BetterAuthMiddleware(BaseHTTPMiddleware):
    """
    Middleware para validar sessões do Better Auth no FastAPI.
    Lê o cookie 'better-auth.session_token' e verifica na tabela 'ba_session'.
    """
    async def dispatch(self, request: Request, call_next):
        # Ignorar requisições OPTIONS (CORS preflight)
        if request.method == "OPTIONS":
            return await call_next(request)

        # Ignorar rotas que não precisam de auth (ajuste conforme necessário)
        # Por exemplo, se houver uma rota de webhook ou docs pública
        public_paths = ["/docs", "/redoc", "/openapi.json", "/api/v1/auth", "/api/v1/health", "/api/v1/status"]
        if any(request.url.path.startswith(path) for path in public_paths):
            return await call_next(request)

        session_token = request.cookies.get("better-auth.session_token")
        
        # O cookie pode estar no formato token.hash ou URL-encoded.
        # O banco de dados guarda apenas o token original.
        if session_token:
            if "." in session_token:
                session_token = session_token.split(".")[0]
            session_token = urllib.parse.unquote(session_token)
        
        if not session_token:
            # Se não houver token, permitimos passar mas sem request.state.user
            # As rotas protegidas devem checar request.state.user
            request.state.user = None
            # Para rotas da API, vamos ser mais rigorosos e retornar 401 se for /api/
            if request.url.path.startswith("/api/v1") and not request.url.path.startswith("/api/v1/public"):
                 return JSONResponse(
                    status_code=401,
                    content={"detail": "Não autenticado. Cookie de sessão ausente."},
                )
            return await call_next(request)

        try:
            # Validação direta no banco de dados SQLite
            async with async_engine.connect() as conn:
                # Query para buscar a sessão e o usuário associado
                # Nota: Better Auth usa camelCase nos campos por padrão no JS,
                # mas o CLI migrate pode ter criado snake_case ou preservado camelCase.
                # Pelas logs do migrate: expiresAt, userId, etc (camelCase).
                query = text("""
                    SELECT u.* 
                    FROM user u
                    JOIN session s ON s.userId = u.id
                    WHERE s.token = :token AND s.expiresAt > :now
                """)
                
                # BigInt no JS -> Timestamp no SQLite
                now_ms = int(time.time() * 1000)
                result = await conn.execute(query, {"token": session_token, "now": now_ms})
                user = result.fetchone()

                if not user:
                    return JSONResponse(
                        status_code=401,
                        content={"detail": "Sessão inválida ou expirada."},
                    )

                # Popula request.state com os dados do usuário
                # Convertendo a linha do banco para um dicionário útil
                request.state.user = dict(user._mapping)

        except Exception as e:
            print(f"[AUTH_MIDDLEWARE] Erro ao validar sessão: {e}")
            return JSONResponse(
                status_code=500,
                content={"detail": f"Erro interno ao validar autenticação: {str(e)}"},
            )

        return await call_next(request)
