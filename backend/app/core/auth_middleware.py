from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from sqlalchemy import select
from app.core.database import async_session_factory as SessionLocal
from app.core.company import Company
from app.core.context import company_context

class CompanyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # 1. Bypass para rotas públicas e internas
        if request.url.path.startswith("/api/v1/health") or request.url.path == "/health" or request.url.path == "/":
            return await call_next(request)

        # 2. Injetar usuário fixo de desenvolvimento
        dev_user = {
            "id": "dev_user_fixed_id",
            "email": "dev@animoshop.com.br",
            "name": "Desenvolvedor (Better Auth Removido)",
            "role": "admin"
        }
        request.state.user = dev_user

        # 3. Identificar empresa pelo Header (x-company-slug) e validar com banco de dados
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
                        "trading_name": company_data.trading_name
                    }
                    request.state.company = company_dict
                    
                    # 4. Injetar no ContextVar (HACK: Não é ideal rodar db em middleware, 
                    # mas manteve-se a estrutura para não quebrar compatibilidade)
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
