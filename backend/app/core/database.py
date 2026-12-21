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

from __future__ import annotations

import os
import re
from typing import TYPE_CHECKING, AsyncGenerator, Callable, Optional, TypeVar, Union

import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings

if TYPE_CHECKING:
    import polars as pl
    from sqlmodel import Session as SQLModelSession

_T = TypeVar("_T")


async def run_sync_sqlmodel(
    session: AsyncSession,
    fn: Callable[["SQLModelSession"], _T],
) -> _T:
    """Execute a synchronous SQLModel callable on the active AsyncSession connection."""
    from sqlmodel import Session as SQLModelSession

    return await session.run_sync(lambda sync_s: fn(SQLModelSession(bind=sync_s.connection())))

log = structlog.get_logger("database")

_SCHEMA_NAME_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]{0,62}$")


def validate_schema_name(schema_name: str) -> str:
    """Validate PostgreSQL schema identifier before interpolating into SET search_path."""
    if not _SCHEMA_NAME_RE.match(schema_name):
        raise ValueError(f"Invalid PostgreSQL schema identifier: {schema_name!r}")
    return schema_name


# =============================================================================
# 1. APP DATABASE - ASYNC ENGINE (CRUD Operations)
# =============================================================================

def _get_async_database_url() -> str:
    """Convert DATABASE_URL to async-compatible format."""
    url = settings.DATABASE_URL

    if url.startswith("sqlite:///"):
        return url.replace("sqlite:///", "sqlite+aiosqlite:///")
    elif url.startswith("postgresql://") or url.startswith("postgres://"):
        async_url = url.replace("postgresql://", "postgresql+asyncpg://").replace("postgres://", "postgresql+asyncpg://")
        async_url = re.sub(r'[?&]sslmode=[^&]*', '', async_url)
        async_url = async_url.replace('?&', '?').rstrip('?')
        return async_url
    elif url.startswith("postgresql+asyncpg://"):
        return url
    else:
        return url


def _needs_ssl() -> bool:
    """Check if the DATABASE_URL requires SSL (e.g., Neon, cloud PostgreSQL)."""
    url = settings.DATABASE_URL
    return "sslmode=require" in url or "neon.tech" in url


_async_url = _get_async_database_url()

if _async_url.startswith("sqlite"):
    db_file = _async_url.split("///")[-1]
    if db_file == ":memory:" or db_file.startswith("file::memory:"):
        log.debug("database.connect", dialect="sqlite", target=":memory:")
    else:
        log.debug("database.connect", dialect="sqlite", target=os.path.abspath(db_file))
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
    _connect_args: dict = {
        "statement_cache_size": 0,
        "server_settings": {
            "application_name": "pareto-python",
            "statement_timeout": "30000",
            "lock_timeout": "5000",
            "idle_in_transaction_session_timeout": "60000",
        },
    }
    if _needs_ssl():
        import ssl
        ssl_ctx = ssl.create_default_context()
        verify_none = os.getenv("DB_SSL_VERIFY_NONE", "").lower() in ("1", "true", "yes")
        if verify_none:
            ssl_ctx.check_hostname = False
            ssl_ctx.verify_mode = ssl.CERT_NONE
            log.warning("database.connect", dialect="postgresql", ssl="unverified")
        else:
            try:
                import certifi
                ssl_ctx.load_verify_locations(cafile=certifi.where())
            except Exception as exc:
                log.warning("database.ssl_certifi_load_failed", error=str(exc))
            log.info("database.connect", dialect="postgresql", ssl="verified")
        _connect_args["ssl"] = ssl_ctx
    else:
        log.info("database.connect", dialect="postgresql", ssl="none")
    _engine_kwargs["connect_args"] = _connect_args
    async_engine = create_async_engine(_async_url, **_engine_kwargs)


async_session_factory = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False
)


async def _finish_session(session: AsyncSession) -> None:
    """Commit only when the session actually has pending work or an open transaction."""
    if session.info.get("read_only"):
        if session.in_transaction():
            await session.rollback()
        return
    if session.new or session.dirty or session.deleted or session.in_transaction():
        await session.commit()


async def get_async_session() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency: Yields an async session for CRUD operations.
    Usage: Depends(get_async_session) in FastAPI routes.
    """
    async with async_session_factory() as session:
        try:
            yield session
            await _finish_session(session)
        except Exception:
            await session.rollback()
            raise


async def get_readonly_session() -> AsyncGenerator[AsyncSession, None]:
    """Yield a read-only session that never commits; releases its transaction on exit."""
    async with async_session_factory() as session:
        session.info["read_only"] = True
        try:
            yield session
        except Exception:
            if session.in_transaction():
                await session.rollback()
            raise
        else:
            if session.in_transaction():
                await session.rollback()


# Alias for FastAPI dependency injection
get_db = get_async_session


async def get_tenant_session(schema_name: str) -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency: Yields an async session bound to a specific company schema.
    For PostgreSQL, scopes search_path to the transaction (SET LOCAL) and resets on exit.
    """
    is_pg_tenant = (
        settings.DATABASE_URL.startswith("postgresql")
        and bool(schema_name)
        and schema_name != "public"
    )
    safe_schema = validate_schema_name(schema_name) if is_pg_tenant else None

    async with async_session_factory() as session:
        try:
            if safe_schema:
                await session.execute(text(f"SET LOCAL search_path TO {safe_schema}, public"))
            yield session
            await _finish_session(session)
        except Exception:
            await session.rollback()
            raise


async def create_company_schema(schema_name: str):
    """
    Creates a new schema (company scope) in PostgreSQL if it doesn't exist,
    and runs SQLModel metadata create_all specifically for that schema.
    """
    if not settings.DATABASE_URL.startswith("postgresql"):
        log.debug("database.skip_schema_creation", schema_name=schema_name)
        return

    from sqlmodel import SQLModel

    safe_schema = validate_schema_name(schema_name)
    register_sqlmodel_metadata()
    async with async_engine.begin() as conn:
        await conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {safe_schema}"))
        await conn.execute(text(f"SET LOCAL search_path TO {safe_schema}"))
        await conn.run_sync(SQLModel.metadata.create_all)


def register_sqlmodel_metadata() -> None:
    """Import every SQLModel module that participates in the app schema.

    Keeping this registration in one place prevents ``create_all`` and the
    migration bootstrap command from seeing different dependency graphs.
    """
    import app.modules.romaneio.models  # noqa: F401
    import app.modules.auth.models  # noqa: F401
    import app.modules.bot_query.models  # noqa: F401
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
    from sqlmodel import SQLModel
    from app.modules.organization.capabilities import ensure_default_capabilities

    register_sqlmodel_metadata()

    # 1. Test database connectivity and ensure base tables exist (dev/test only; prod uses Alembic)
    async with async_engine.begin() as conn:
        await conn.execute(text("SELECT 1"))
        if settings.ENV != "production":
            await conn.run_sync(SQLModel.metadata.create_all)

    # 2. Check if heavy schema sync is requested explicitly
    run_sync_on_boot = os.getenv("RUN_SCHEMA_SYNC_ON_STARTUP", "").lower() in ("1", "true", "yes")
    if run_sync_on_boot:
        from app.core.migrate_schema import run_schema_sync
        await run_schema_sync()
        return

    async with async_session_factory() as session:
        await ensure_default_capabilities(session)
        await session.commit()


# =============================================================================
# 2. ERP DATABASE - POLARS ENGINE (Analytics Reads)
# =============================================================================

def read_erp_polars(
    query: str,
    params: Optional[Union[tuple, list, dict]] = None,
    creds: Optional[dict] = None,
    raise_on_error: bool = True,
) -> "pl.DataFrame":
    """
    Execute a read-only query against the ERP SQL Server database.
    Delegates to the centralized ERP gateway with connection pooling.
    """
    from app.core.erp_gateway import query_df
    return query_df(query, params=params, creds=creds, raise_on_error=raise_on_error)

