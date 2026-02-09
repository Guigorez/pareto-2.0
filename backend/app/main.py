from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(
    title="Pareto 2.0 API",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    lifespan=lifespan,
)

# Set all CORS enabled origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "http://localhost:8000",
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

        print("--- API ERROR TRACEBACK ---", file=sys.stderr)
        traceback.print_exc(file=sys.stderr)
        raise exc


@app.get("/health")
def health_check():
    return {"status": "ok", "db": "connected"}


@app.get("/")
def root():
    return {"message": "Welcome to Pareto 2.0 API"}


from app.modules.auth.router import router as auth_router
from app.modules.finance.router import router as finance_router
from app.modules.inventory.router import router as inventory_router
from app.modules.sales.router import router as sales_router
from app.modules.tasks.router import router as tasks_router

app.include_router(
    finance_router, prefix=f"{settings.API_V1_STR}/finance", tags=["Finance"]
)
app.include_router(sales_router, prefix=f"{settings.API_V1_STR}/sales", tags=["Sales"])
app.include_router(auth_router, prefix=settings.API_V1_STR, tags=["Authentication"])
app.include_router(
    inventory_router, prefix=f"{settings.API_V1_STR}/inventory", tags=["Inventory"]
)
app.include_router(
    tasks_router, prefix=f"{settings.API_V1_STR}/tasks", tags=["Tasks"]
)
