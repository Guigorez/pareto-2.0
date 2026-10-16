"""
Hybrid Database Layer for Pareto ERP
=====================================

This module implements a dual-engine strategy:
1. ASYNC ENGINE (SQLAlchemy Async) - For CRUD operations (transactions)
2. POLARS ENGINE (ConnectorX) - For analytics reads (blazing fast)

Architecture:
- App DB: SQLite (dev) or PostgreSQL (prod) via async SQLAlchemy
- ERP DB: SQL Server (read-only) via ConnectorX -> Polars DataFrame
"""

import os
from typing import AsyncGenerator, Optional, Union
from urllib.parse import quote_plus

import polars as pl
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

try:
    from sqlalchemy.orm import registry
    mapper_registry = registry()
    Base = mapper_registry.generate_base()
except ImportError:
    from sqlalchemy.ext.declarative import declarative_base
    Base = declarative_base()

from app.core.config import settings


# Once this revision is applied, the public schema no longer needs the legacy
# ALTER TABLE fallback during every application startup.
LEGACY_SCHEMA_MIGRATION_REVISION = "a0b1c2d3e4f5"

# =============================================================================
# 1. APP DATABASE - ASYNC ENGINE (CRUD Operations)
# =============================================================================

def _get_async_database_url() -> str:
    """Convert DATABASE_URL to async-compatible format."""
    url = settings.DATABASE_URL
    
    if url.startswith("sqlite:///"):
        # SQLite: sqlite:/// -> sqlite+aiosqlite:///
        return url.replace("sqlite:///", "sqlite+aiosqlite:///")
    elif url.startswith("postgresql://") or url.startswith("postgres://"):
        # PostgreSQL: postgresql:// -> postgresql+asyncpg://
        # Strip sslmode from query params (asyncpg handles SSL differently)
        async_url = url.replace("postgresql://", "postgresql+asyncpg://").replace("postgres://", "postgresql+asyncpg://")
        # Remove sslmode parameter as asyncpg doesn't accept it as URL param
        import re
        async_url = re.sub(r'[?&]sslmode=[^&]*', '', async_url)
        # Clean up dangling ? or &
        async_url = async_url.replace('?&', '?').rstrip('?')
        return async_url
    elif url.startswith("postgresql+asyncpg://"):
        # Already async
        return url
    else:
        # Fallback: return as-is
        return url


def _needs_ssl() -> bool:
    """Check if the DATABASE_URL requires SSL (e.g., Neon, cloud PostgreSQL)."""
    url = settings.DATABASE_URL
    return "sslmode=require" in url or "neon.tech" in url


# Create async engine
_async_url = _get_async_database_url()

if _async_url.startswith("sqlite"):
    import os
    db_file = _async_url.split("///")[-1]
    print(f"[DATABASE] Connecting to SQLite: {os.path.abspath(db_file)}")
    async_engine = create_async_engine(
        _async_url,
        echo=False,
        connect_args={"check_same_thread": False}
    )
else:
    _engine_kwargs = {
        "echo": False,
        "pool_pre_ping": True,
        "pool_size": 5,
        "max_overflow": 10,
        "pool_recycle": 300,
    }
    _connect_args = {"statement_cache_size": 0}
    if _needs_ssl():
        import os
        import ssl
        ssl_ctx = ssl.create_default_context()
        verify_none = os.getenv("DB_SSL_VERIFY_NONE", "").lower() in ("1", "true", "yes")
        if verify_none:
            ssl_ctx.check_hostname = False
            ssl_ctx.verify_mode = ssl.CERT_NONE
            print("[DATABASE] Connecting to PostgreSQL (SSL enabled, unverified fallback)")
        else:
            try:
                import certifi
                ssl_ctx.load_verify_locations(cafile=certifi.where())
            except Exception:
                pass
            print("[DATABASE] Connecting to PostgreSQL (SSL verified)")
        _connect_args["ssl"] = ssl_ctx
    else:
        print(f"[DATABASE] Connecting to PostgreSQL")
    _engine_kwargs["connect_args"] = _connect_args
    async_engine = create_async_engine(_async_url, **_engine_kwargs)


# Session factory
async_session_factory = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False
)


async def get_async_session() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency: Yields an async session for CRUD operations.
    Usage: Depends(get_async_session) in FastAPI routes.
    """
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


# Alias for FastAPI dependency injection
get_db = get_async_session


async def get_tenant_session(schema_name: str) -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency: Yields an async session bound to a specific company schema.
    For PostgreSQL, it sets the search_path. For SQLite, it ignores it.
    """
    async with async_session_factory() as session:
        try:
            if settings.DATABASE_URL.startswith("postgresql") and schema_name and schema_name != "public":
                from sqlalchemy import text
                # Set the search path to the company's dedicated schema and public fallback
                await session.execute(text(f"SET search_path TO {schema_name}, public"))
            else:
                # SQLite fallback (no true schema separation)
                pass
                
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def create_company_schema(schema_name: str):
    """
    Creates a new schema (company scope) in PostgreSQL if it doesn't exist,
    and runs SQLModel metadata create_all specifically for that schema.
    """
    if not settings.DATABASE_URL.startswith("postgresql"):
        print(f"[DB] Skipping schema creation for {schema_name} (Not PostgreSQL)")
        return
        
    from sqlalchemy import text
    from sqlmodel import SQLModel
    
    async with async_engine.begin() as conn:
        # Create the schema
        await conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {schema_name}"))
        # Temporarily set search_path to the new schema to create tables there
        await conn.execute(text(f"SET search_path TO {schema_name}"))
        # Create all tables (this will create them in the active schema)
        await conn.run_sync(SQLModel.metadata.create_all)
        # Reset search_path
        await conn.execute(text("SET search_path TO public"))


def register_sqlmodel_metadata() -> None:
    """Import every SQLModel module that participates in the app schema.

    Keeping this registration in one place prevents ``create_all`` and the
    migration bootstrap command from seeing different dependency graphs.
    """
    import app.modules.auth.models  # noqa: F401
    import app.modules.config.models  # noqa: F401
    import app.modules.finance.marketplace.models  # noqa: F401
    import app.modules.finance.models  # noqa: F401
    import app.modules.forecasting.models  # noqa: F401
    import app.modules.inventory.models  # noqa: F401
    import app.modules.integrations.microsoft.models  # noqa: F401
    import app.modules.mercado_livre.models  # noqa: F401
    import app.modules.notifications.models  # noqa: F401
    import app.modules.purchase.models  # noqa: F401
    import app.modules.refunds.models  # noqa: F401
    import app.modules.rma.models  # noqa: F401
    import app.modules.sales.models  # noqa: F401
    import app.modules.tasks.focus_models  # noqa: F401
    import app.modules.tasks.models  # noqa: F401
    import app.modules.tasks.workflow_models  # noqa: F401
    import app.modules.organization.models  # noqa: F401
    import app.modules.audit.models  # noqa: F401
    import app.modules.workflow.models  # noqa: F401
    import app.modules.home.models  # noqa: F401

    import app.core.company  # noqa: F401
    import app.core.jobs  # noqa: F401


async def init_db():
    """
    Initialize database connection and essential startup capabilities.
    Heavy schema alterations are offloaded to app.core.migrate_schema to guarantee <1s boot times.
    Set RUN_SCHEMA_SYNC_ON_STARTUP=true to run complete DDL synchronization on boot.
    """
    from sqlmodel import SQLModel, select
    from sqlalchemy import text
    from app.core.company import Company, UserCompany
    from app.modules.organization.capabilities import ensure_default_capabilities

    register_sqlmodel_metadata()

    # 1. Test database connectivity and ensure base tables exist
    async with async_engine.begin() as conn:
        await conn.execute(text("SELECT 1"))
        await conn.run_sync(SQLModel.metadata.create_all)

    # 2. Check if heavy schema sync is requested explicitly
    run_sync_on_boot = os.getenv("RUN_SCHEMA_SYNC_ON_STARTUP", "").lower() in ("1", "true", "yes")
    if run_sync_on_boot:
        from app.core.migrate_schema import run_schema_sync
        await run_schema_sync()
        return

    # 3. Fast-path: ensure capability catalog is present and default company exists
    async with async_session_factory() as session:
        await ensure_default_capabilities(session)

        # Ensure default company if clean database
        companies_stmt = select(Company.id).where(Company.is_active == True).limit(1)
        res = await session.execute(companies_stmt)
        if not res.scalar_one_or_none():
            default_company = Company(
                id=1,
                slug="animoshop",
                name="AnimoShop",
                trading_name="AnimoShop",
                schema_name="public",
                is_active=True
            )
            session.add(default_company)
            await session.commit()

            user_company_link = UserCompany(
                user_id="dev_user_fixed_id",
                company_id=1,
                role="Admin",
                is_default=True
            )
            session.add(user_company_link)
            await session.commit()


async def _migrate_sale_items_from_json():
    """
    One-time migration: extract items from Sale.items JSON and populate sale_items.
    Efficient LEFT JOIN implementation to avoid startup hangs.
    """
    import json as _json
    from app.modules.inventory.cost_overrides import get_cost_for_sku

    async with async_session_factory() as session:
        try:
            # FIND sales that are in 'sales' but NOT in 'sale_items'
            res = await session.execute(
                text("""
                    SELECT s.id, s.company_id, s.items 
                    FROM sales s 
                    LEFT JOIN sale_items si ON s.id = si.sale_id 
                    WHERE si.sale_id IS NULL AND s.items != '[]' AND s.items IS NOT NULL
                    LIMIT 2000
                """)
            )
            to_migrate = res.fetchall()

            if not to_migrate:
                return

            print(f"[DB INIT] sale_items migration: {len(to_migrate)} sales found.")
            
            params = []
            for sale_id, company_id, items_json in to_migrate:
                try:
                    items = _json.loads(items_json) if isinstance(items_json, str) else (items_json or [])
                    if isinstance(items, list):
                        for item in items:
                            code = str(item.get("code") or "").strip() or None
                            params.append({
                                "sale_id": sale_id,
                                "company_id": company_id,
                                "code": code,
                                "name": (item.get("name") or "").strip() or None,
                                "quantity": float(item.get("quantity") or 0),
                                "price": float(item.get("price") or 0),
                                "cost": get_cost_for_sku(code, float(item.get("cost") or item.get("cost_price") or 0)),
                                "real_commission": None,
                                "consolidated_at": None
                            })
                except Exception:
                    continue

            if params:
                for i in range(0, len(params), 1000):
                    await session.execute(
                        text("""
                            INSERT INTO sale_items (sale_id, company_id, code, name, quantity, price, cost, real_commission, consolidated_at)
                            VALUES (:sale_id, :company_id, :code, :name, :quantity, :price, :cost, :real_commission, :consolidated_at)
                        """),
                        params[i:i+1000]
                    )
                await session.commit()
                print(f"[DB INIT] Migrated {len(params)} sale items.")
        except Exception as e:
            await session.rollback()
            print(f"[DB INIT] Migration error: {e}")


# =============================================================================
# 2. ERP DATABASE - POLARS ENGINE (Analytics Reads)
# =============================================================================

def _get_erp_credentials() -> dict:
    """Get ERP credentials from the current company context."""
    from app.core.context import company_context
    company = company_context.get()
    if not company:
        raise ValueError("Contexto de empresa não encontrado. Não é possível conectar ao ERP.")
    return {
        "server": company.get("erp_server"),
        "database": company.get("erp_database"),
        "user": company.get("erp_user"),
        "password": company.get("erp_password"),
    }


def _get_erp_connection_string(format_type: str = "odbc") -> str:
    """Build SQL Server connection string from the current company context."""
    creds = _get_erp_credentials()
    password_encoded = quote_plus(creds["password"])
    if format_type == "url":
        return f"mssql+pymssql://{creds['user']}:{password_encoded}@{creds['server']}/{creds['database']}"
    return (
        f"DRIVER={{ODBC Driver 17 for SQL Server}};SERVER={creds['server']};"
        f"DATABASE={creds['database']};UID={creds['user']};PWD={creds['password']};TrustServerCertificate=yes;"
    )



def read_erp_polars(
    query: str,
    params: Optional[Union[tuple, list, dict]] = None,
    creds: Optional[dict] = None,
    raise_on_error: bool = True,
) -> pl.DataFrame:
    """
    Execute a read-only query against the ERP SQL Server database.
    Delegates to the centralized ERP gateway with connection pooling.
    """
    from app.core.erp_gateway import query_df
    return query_df(query, params=params, creds=creds, raise_on_error=raise_on_error)


# =============================================================================
# LEGACY COMPATIBILITY (Sync Session - Deprecated)
# =============================================================================

# Note: These are kept for migration purposes only.
# New code should use get_async_session() or read_erp_polars().

from sqlalchemy import create_engine
from sqlmodel import Session as SQLModelSession

_sync_url = settings.DATABASE_URL
# Ensure it uses sync drivers (psycopg2 for Postgres, standard sqlite3 for SQLite)
_sync_url = _sync_url.replace("postgresql+asyncpg://", "postgresql://").replace("postgres://", "postgresql://")
_sync_url = _sync_url.replace("sqlite+aiosqlite://", "sqlite://")

try:
    if _sync_url.startswith("sqlite"):
        _sync_engine = create_engine(_sync_url, echo=False, connect_args={"check_same_thread": False})
    else:
        _sync_kwargs = {
            "echo": False,
            "pool_pre_ping": True,
            "pool_size": 5,
            "max_overflow": 10,
            "pool_recycle": 300,
        }
        if _needs_ssl():
            _sync_kwargs["connect_args"] = {"sslmode": "require"}
        _sync_engine = create_engine(_sync_url, **_sync_kwargs)
except Exception as _e:
    print(f"[DATABASE] Sync engine creation failed: {_e}")
    _sync_engine = None

# Also expose as `engine` for SQLModel compatibility
engine = _sync_engine


def get_session():
    """
    DEPRECATED: Use get_async_session() instead.
    Kept for legacy route compatibility during migration.
    """
    if _sync_engine is None:
        raise RuntimeError("Sync engine not available. Use get_async_session() instead.")
    with SQLModelSession(_sync_engine) as session:
        yield session



def get_erp_session():
    """
    DEPRECATED: Use read_erp_polars() for analytics queries.
    Legacy get_erp_session is no longer supported in multi-tenant mode natively.
    """
    raise NotImplementedError("Legacy get_erp_session is not supported in multi-tenant mode.")
