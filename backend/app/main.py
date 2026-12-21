from contextlib import AsyncExitStack, asynccontextmanager
try:
    import sentry_sdk
except ImportError:
    sentry_sdk = None

import os
import re
import time
import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, ORJSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address
from sqlalchemy.exc import SQLAlchemyError
from starlette.middleware.gzip import GZipMiddleware

from app.core.config import settings
from app.core.database import init_db
from app.core.logging import setup_logging
from app.core.time import utcnow
from app.core.auth_middleware import CompanyMiddleware
from app.core.request_context import RequestContextMiddleware
from app.modules.observability.metrics import http_metrics

def traces_sampler(sampling_context: dict) -> float:
    path = sampling_context.get("asgi_scope", {}).get("path", "")
    if path in ("/health", "/api/v1/health", "/"):
        return 0.0
    return 0.1

if sentry_sdk and settings.SENTRY_DSN:
    sentry_sdk.init(
        dsn=settings.SENTRY_DSN,
        traces_sampler=traces_sampler,
        profiles_sample_rate=0.0,
        enable_logs=True,
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.core.http_client import close_http_client, init_http_client

    init_http_client()
    # Startup
    try:
        await init_db()
    except Exception:
        logger.exception("api.startup.init_db_failed")

    async with AsyncExitStack() as stack:
        mcp_subapp = getattr(app.state, "mcp_subapp", None)
        if mcp_subapp is not None:
            await stack.enter_async_context(mcp_subapp.router.lifespan_context(mcp_subapp))

        logger.info("api.startup.ready")
        try:
            yield
        finally:
            await close_http_client()
            logger.info("api.shutdown.stopped")


is_prod = getattr(settings, "ENV", "development") == "production"
setup_logging(json_logs=is_prod)
logger = structlog.get_logger(__name__)
logger.info("api.started", environment=getattr(settings, "ENV", "development"))

# Setup Rate Limiter
limiter = Limiter(key_func=get_remote_address, default_limits=["100/minute"])


app = FastAPI(
    title="Pareto 2.0 API",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    default_response_class=ORJSONResponse,
    lifespan=lifespan,
)

# Apply Rate Limiter
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

@app.get("/api/v1/health")
@app.get("/health")
async def health_check():
    return {"status": "ok", "timestamp": utcnow().isoformat()}

# --- MIDDLEWARES ---

# 1. Company Middleware (Inner - Contexto)
app.add_middleware(CompanyMiddleware)

# 2. CORS (Outer - Security Headers)
CORS_ALLOW_ORIGINS = [
    *map(str, settings.BACKEND_CORS_ORIGINS),
    "http://tauri.localhost",
    "https://tauri.localhost",
    "tauri://localhost",
]
CORS_ALLOW_ORIGIN_REGEX = r"https://.*\.vercel\.app|https?://(localhost|127\.0\.0\.1)(:\d+)?"
_CORS_ORIGIN_PATTERN = re.compile(CORS_ALLOW_ORIGIN_REGEX)


def _allowed_cors_origin(request: Request) -> str | None:
    origin = request.headers.get("origin")
    if not origin:
        return None
    if origin in CORS_ALLOW_ORIGINS or _CORS_ORIGIN_PATTERN.fullmatch(origin):
        return origin
    return None


app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ALLOW_ORIGINS,
    allow_origin_regex=CORS_ALLOW_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "X-Total-Records",
        "X-Process-Time",
        "X-Request-ID",
        "X-Has-More",
        "X-Oldest-Id",
        "X-Newest-Id",
    ],
)

# 2b. Transparent gzip compression for non-streaming JSON responses
app.add_middleware(GZipMiddleware, minimum_size=1000)

# 3. Request correlation for logs, Sentry and audit events
app.add_middleware(RequestContextMiddleware)

# 4. Exception Handling (Global)
@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(request: Request, exc: SQLAlchemyError):
    logger.exception("api.database_error", path=request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "message": "Erro interno de banco de dados",
            "path": request.url.path
        },
    )

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    response = JSONResponse(
        status_code=422,
        content={"message": "Erro de validação", "detail": [{"loc": e.get("loc", []), "msg": e.get("msg", ""), "type": e.get("type", "")} for e in exc.errors()], "path": request.url.path},
    )
    return response

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("api.unhandled_error", path=request.url.path)
    headers = {}
    origin = _allowed_cors_origin(request)
    if origin:
        headers = {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Vary": "Origin",
        }
    return JSONResponse(
        status_code=500,
        content={"message": "Erro interno do servidor", "path": request.url.path},
        headers=headers,
    )

# 5. Custom timing header (Outermost - for observability, pure ASGI)
class ProcessTimeMiddleware:
    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        start_time = time.perf_counter()
        status_code = 500
        method = scope.get("method", "GET")
        path = scope.get("path", "/")

        async def send_wrapper(message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                elapsed = time.perf_counter() - start_time
                headers = list(message.get("headers", []))
                headers.append((b"x-process-time", str(elapsed).encode("latin-1")))
                message = {**message, "headers": headers}
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            process_time = time.perf_counter() - start_time
            state = scope.get("state") or {}
            company = state.get("company") if isinstance(state, dict) else None
            company_id = company.get("id") if isinstance(company, dict) else None
            http_metrics.record(
                company_id=int(company_id) if company_id is not None else None,
                method=method,
                path=path,
                status_code=status_code,
                duration_ms=process_time * 1_000,
                route_template=getattr(scope.get("route"), "path", None),
            )


app.add_middleware(ProcessTimeMiddleware)


# --- ROUTERS ---

from app.modules.config.router import router as config_router
from app.modules.finance.marketplace.router import router as marketplace_router
from app.modules.finance.lisalog.router import router as lisalog_router
from app.modules.finance.router import router as finance_router
from app.modules.forecasting.router import router as forecasting_router
from app.modules.home.router import router as home_router
from app.modules.inventory.abc_xyz_router import router as abc_xyz_router
from app.modules.inventory.router import router as inventory_router
from app.modules.inventory.sync_router import router as inventory_sync_router
from app.modules.notifications.router import router as notifications_router
from app.modules.purchase.router import router as purchase_router
from app.modules.purchase.router_operation import router as operation_router
from app.modules.purchase.router_simulation import router as simulation_router
from app.modules.purchase.router_factory import router as factory_router
from app.modules.purchase.router_etiquetas import router as etiquetas_router
from app.modules.reports.router import router as reports_router
from app.modules.sales.ads_router import router as ads_router
from app.modules.bot_query.router import router as bot_query_router
from app.modules.sales.router import router as sales_router
from app.modules.sales.sync_router import router as sales_sync_router
from app.modules.search.router import router as search_router
from app.modules.tasks.router import router as tasks_router
from app.modules.tasks.focus_router import router as tasks_focus_router
from app.modules.audit.router import router as audit_router
from app.modules.observability.router import router as observability_router

from app.modules.cron.router import router as cron_router
from app.modules.mercado_livre.router import router as mercado_livre_router
from app.modules.rma.router import router as rma_router
from app.modules.integrations.microsoft.router import router as microsoft_router
from app.modules.shipping.router import router as shipping_router
from app.modules.shipping.correios_router import router as correios_router
from app.modules.romaneio.router import router as romaneio_router

app.include_router(sales_router, prefix=f"{settings.API_V1_STR}/sales", tags=["Sales"])
app.include_router(sales_sync_router, prefix=f"{settings.API_V1_STR}/sync", tags=["Sales Sync"])
app.include_router(inventory_router, prefix=f"{settings.API_V1_STR}/inventory", tags=["Inventory"])
app.include_router(inventory_sync_router, prefix=f"{settings.API_V1_STR}/inventory/sync", tags=["Inventory Sync"])
app.include_router(finance_router, prefix=f"{settings.API_V1_STR}/finance", tags=["Finance"])
app.include_router(forecasting_router, prefix=f"{settings.API_V1_STR}/forecasting", tags=["Forecasting"])
app.include_router(marketplace_router, prefix=f"{settings.API_V1_STR}/finance/marketplace", tags=["Finance Marketplace"])
app.include_router(lisalog_router, prefix=f"{settings.API_V1_STR}/finance/lisalog", tags=["Finance LisaLog"])
app.include_router(purchase_router, prefix=f"{settings.API_V1_STR}/purchase", tags=["Purchases"])
app.include_router(simulation_router, prefix=f"{settings.API_V1_STR}/purchase", tags=["Purchase Simulation"])
app.include_router(operation_router, prefix=f"{settings.API_V1_STR}/purchase/operations", tags=["Purchase Operations"])
app.include_router(factory_router, prefix=f"{settings.API_V1_STR}/purchase", tags=["Purchase Factories"])
app.include_router(etiquetas_router, prefix=f"{settings.API_V1_STR}/purchase", tags=["Purchase Etiquetas"])
app.include_router(tasks_router, prefix=f"{settings.API_V1_STR}/tasks", tags=["Tasks"])
app.include_router(tasks_focus_router, prefix=f"{settings.API_V1_STR}/tasks", tags=["Tasks Focus"])
app.include_router(audit_router, prefix=f"{settings.API_V1_STR}/audit", tags=["Audit"])
app.include_router(observability_router, prefix=f"{settings.API_V1_STR}/observability", tags=["Observability"])
app.include_router(rma_router, prefix=f"{settings.API_V1_STR}/rma", tags=["RMA / Assistência Técnica"])
from app.modules.auth.router_companies import router as auth_companies_router
from app.modules.auth.router_members import router as members_router
from app.modules.auth.router_teams import router as teams_router
from app.modules.organization.router import router as organization_router
from app.modules.admin.router_companies import router as admin_companies_router
from app.modules.presence.router import router as presence_router

app.include_router(auth_companies_router, prefix=f"{settings.API_V1_STR}/auth", tags=["Auth Companies"])
app.include_router(members_router, prefix=f"{settings.API_V1_STR}/members", tags=["Members"])
app.include_router(teams_router, prefix=f"{settings.API_V1_STR}/teams", tags=["Teams"])
app.include_router(organization_router, prefix=f"{settings.API_V1_STR}/organization", tags=["Organization & Access"])
app.include_router(presence_router, prefix=f"{settings.API_V1_STR}/presence", tags=["Presence"])
app.include_router(admin_companies_router, prefix=f"{settings.API_V1_STR}/admin/companies", tags=["Admin Companies"])
app.include_router(config_router, prefix=f"{settings.API_V1_STR}/config", tags=["Configuration"])
app.include_router(search_router, prefix=f"{settings.API_V1_STR}/search", tags=["Search"])
app.include_router(reports_router, prefix=f"{settings.API_V1_STR}/reports", tags=["Reports"])
app.include_router(notifications_router, prefix=f"{settings.API_V1_STR}/notifications", tags=["Notifications"])
app.include_router(home_router, prefix=f"{settings.API_V1_STR}/home", tags=["Home Dashboard"])
app.include_router(ads_router, prefix=f"{settings.API_V1_STR}/ads", tags=["ADS / Marketing"])
app.include_router(bot_query_router)
app.include_router(cron_router, prefix=f"{settings.API_V1_STR}/cron", tags=["Cron Jobs"])
app.include_router(abc_xyz_router, prefix=f"{settings.API_V1_STR}/inventory", tags=["Inventory Analytics"])
app.include_router(mercado_livre_router, prefix=f"{settings.API_V1_STR}/ml", tags=["Mercado Livre"])
app.include_router(microsoft_router, prefix=f"{settings.API_V1_STR}", tags=["Integrations - Microsoft"])
app.include_router(shipping_router, prefix=f"{settings.API_V1_STR}/shipping", tags=["Shipping"])
app.include_router(romaneio_router, prefix=f"{settings.API_V1_STR}/romaneio", tags=["Romaneio / Devoluções"])
app.include_router(correios_router, prefix=f"{settings.API_V1_STR}/correios", tags=["Correios CWS"])

# --- STATIC FILES FOR UPLOADS ---
from fastapi.staticfiles import StaticFiles

UPLOAD_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "uploads"))
os.makedirs(os.path.join(UPLOAD_DIR, "products"), exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

@app.get("/")
async def root():
    return {
        "app": "Pareto 2.0 API",
        "status": "operational",
        "version": "2.4.0",
        "docs": "/docs"
    }


def configure_integrated_mcp(target_app: FastAPI):
    """Optionally mount the Streamable HTTP MCP subapp onto the main API."""
    http_enabled = os.environ.get("PARETO_MCP_HTTP_ENABLED", "").strip().lower() in {"1", "true", "yes"}
    if not http_enabled:
        target_app.state.mcp_subapp = None
        return None

    from app.modules.bot_query.http_server import (
        OAUTH_CLIENT_ID_ENV,
        RESOURCE_URL_ENV,
        _allow_dynamic_clients,
        build_http_mcp_app,
    )

    has_client_rule = bool(os.environ.get(OAUTH_CLIENT_ID_ENV, "").strip()) or _allow_dynamic_clients()
    if not has_client_rule or not os.environ.get(RESOURCE_URL_ENV, "").strip():
        logger.warning(
            "mcp.http.skipped_missing_env",
            required=[OAUTH_CLIENT_ID_ENV, RESOURCE_URL_ENV],
        )
        target_app.state.mcp_subapp = None
        return None

    import httpx

    mcp_subapp = build_http_mcp_app(
        transport=httpx.ASGITransport(app=target_app),
        stateless_http=True,
    )
    target_app.state.mcp_subapp = mcp_subapp
    target_app.mount("/", mcp_subapp)
    return mcp_subapp


configure_integrated_mcp(app)
