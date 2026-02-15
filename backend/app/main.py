from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await init_db()
    
    # Setup scheduler for ERP sync (4x daily)
    try:
        from app.core.scheduler import setup_scheduler, shutdown_scheduler
        from app.core.sync_engine import sync_sales_from_erp
        await setup_scheduler(sync_sales_from_erp)
        print("[STARTUP] Scheduler initialized with 4 daily sync jobs")
    except Exception as e:
        print(f"[STARTUP] Scheduler setup failed (non-critical): {e}")
    
    yield
    
    # Shutdown
    try:
        from app.core.scheduler import shutdown_scheduler
        shutdown_scheduler()
    except Exception:
        pass



app = FastAPI(
    title="Pareto 2.0 API",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    lifespan=lifespan,
)

from app.modules.sales import forecasting as fc_mod





# REORDERED: CORS MUST BE FIRST to handle OPTIONS preflight properly
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "http://localhost:3003",
        "http://localhost:8000",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3002",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def catch_exceptions_middleware(request, call_next):
    try:
        return await call_next(request)
    except Exception as exc:
        import sys
        import traceback
        
        # Log to file for debugging
        try:
            with open("api_error.log", "a") as f:
                f.write(f"\n--- ERROR {datetime.utcnow()} ---\n")
                traceback.print_exc(file=f)
        except:
            pass

        print("--- API ERROR TRACEBACK ---", file=sys.stderr)
        traceback.print_exc(file=sys.stderr)
        raise exc


@app.middleware("http")
async def timing_middleware(request, call_next):
    """Measure and log request duration for performance analysis."""
    import time
    start_time = time.perf_counter()
    
    response = await call_next(request)
    
    duration_ms = (time.perf_counter() - start_time) * 1000
    
    # Log slow requests (> 100ms)
    if duration_ms > 100:
        print(f"[SLOW] {request.method} {request.url.path} - {duration_ms:.1f}ms")
    
    # Add timing header for debugging
    response.headers["X-Response-Time"] = f"{duration_ms:.1f}ms"
    
    return response


@app.get("/health")
def health_check():
    return {"status": "ok", "db": "connected"}


@app.get("/")
def root():
    return {"message": "Welcome to Pareto 2.0 API"}


from app.modules.auth.router import router as auth_router
from app.modules.finance.router import router as finance_router
from app.modules.inventory.router import router as inventory_router
from app.modules.inventory.sync_router import router as inventory_sync_router
from app.modules.sales.router import router as sales_router
from app.modules.sales.sync_router import router as sync_router
from app.modules.tasks.router import router as tasks_router
from app.modules.refunds.router import router as refunds_router
from app.modules.config.router import router as config_router

app.include_router(
    finance_router, prefix=f"{settings.API_V1_STR}/finance", tags=["Finance"]
)
app.include_router(sales_router, prefix=f"{settings.API_V1_STR}/sales", tags=["Sales"])
app.include_router(config_router, prefix=f"{settings.API_V1_STR}/config", tags=["Configuration"])
app.include_router(sync_router, prefix=f"{settings.API_V1_STR}/sync", tags=["Sync"])
app.include_router(auth_router, prefix=settings.API_V1_STR, tags=["Authentication"])
app.include_router(
    inventory_router, prefix=f"{settings.API_V1_STR}/inventory", tags=["Inventory"]
)
app.include_router(
    inventory_sync_router,
    prefix=f"{settings.API_V1_STR}/inventory/sync",
    tags=["Inventory Sync"],
)
app.include_router(
    tasks_router, prefix=f"{settings.API_V1_STR}/tasks", tags=["Tasks"]
)
app.include_router(
    refunds_router, prefix=f"{settings.API_V1_STR}/refunds", tags=["Refunds"]
)

# Purchase Module
from app.modules.purchase.router import router as purchase_router
from app.modules.purchase.router_operation import router as operation_router

app.include_router(
    purchase_router, prefix=f"{settings.API_V1_STR}/purchase", tags=["Purchases"]
)
app.include_router(
    operation_router, prefix=f"{settings.API_V1_STR}/purchase/operations", tags=["Purchase Operations"]
)

# Roles & User Management
from app.modules.auth.router_roles import router as roles_router

app.include_router(
    roles_router, prefix=f"{settings.API_V1_STR}/roles", tags=["Roles & Permissions"]
)
