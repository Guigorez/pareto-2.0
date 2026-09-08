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

from typing import AsyncGenerator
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
    }
    _connect_args = {"statement_cache_size": 0}
    if _needs_ssl():
        import ssl
        ssl_ctx = ssl.create_default_context()
        ssl_ctx.check_hostname = False
        ssl_ctx.verify_mode = ssl.CERT_NONE
        _connect_args["ssl"] = ssl_ctx
        print(f"[DATABASE] Connecting to PostgreSQL (SSL enabled)")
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
            if settings.DATABASE_URL.startswith("postgresql"):
                from sqlalchemy import text
                # Set the search path to the company's schema and public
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

    import app.core.company  # noqa: F401


async def init_db():
    """
    Initialize database tables.
    Called on application startup.
    """
    # Import SQLModel models to register them with metadata
    from sqlmodel import SQLModel

    register_sqlmodel_metadata()

    from app.modules.config.models import AppConfig

    from sqlalchemy import text


    async with async_engine.begin() as conn:
        try:
            current_alembic_revision = (
                await conn.execute(
                    text("SELECT version_num FROM alembic_version LIMIT 1")
                )
            ).scalar_one_or_none()
        except Exception:
            # Legacy databases created before Alembic are still supported by
            # the startup fallback until they are baselined explicitly.
            current_alembic_revision = None

        use_legacy_schema_sync = (
            current_alembic_revision != LEGACY_SCHEMA_MIGRATION_REVISION
        )

        # Create SQLModel tables (registered above) in the public schema
        if use_legacy_schema_sync and settings.DATABASE_URL.startswith("postgresql"):
            await conn.execute(text("SET search_path TO public"))
        await conn.run_sync(SQLModel.metadata.create_all)

        # PostgreSQL inline migrations — ADD COLUMN IF NOT EXISTS is idempotent
        if settings.DATABASE_URL.startswith("postgresql"):
            pg_sales_cols = [
                ("real_freight", "DOUBLE PRECISION"),
                ("marketplace_order_id", "TEXT"),
                ("consolidated_at", "TIMESTAMP"),
            ]
            for col, col_type in pg_sales_cols:
                await conn.execute(text(
                    f"ALTER TABLE sales ADD COLUMN IF NOT EXISTS {col} {col_type}"
                ))
            # sale_items table is created by create_all above; ensure FK index exists
            await conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_sale_items_sale_id ON sale_items (sale_id)"
            ))
            await conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_sale_items_company_id ON sale_items (company_id)"
            ))
            # Normalize trailing spaces in channel (one-time, idempotent)
            await conn.execute(text(
                "UPDATE sales SET channel = TRIM(channel) WHERE channel != TRIM(channel)"
            ))
            await conn.execute(text(
                "ALTER TABLE ad_spend ADD COLUMN IF NOT EXISTS ads_consolidated_at TIMESTAMP"
            ))
            await conn.execute(text(
                "ALTER TABLE ad_spend ADD COLUMN IF NOT EXISTS ads_group_id INTEGER"
            ))
            await conn.execute(text(
                "ALTER TABLE ad_spend ADD COLUMN IF NOT EXISTS add_to_cart INTEGER DEFAULT 0"
            ))
            await conn.execute(text(
                "ALTER TABLE ads_plans ADD COLUMN IF NOT EXISTS ads_group_id INTEGER"
            ))
            await conn.execute(text(
                "ALTER TABLE ads_daily_snapshots ADD COLUMN IF NOT EXISTS ads_group_id INTEGER"
            ))
            await conn.execute(text(
                "ALTER TABLE ads_allocation_audit ADD COLUMN IF NOT EXISTS ads_group_id INTEGER"
            ))
            await conn.execute(text(
                "ALTER TABLE product_profiles ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN DEFAULT FALSE"
            ))
            await conn.execute(text(
                "ALTER TABLE product_profiles ADD COLUMN IF NOT EXISTS cost_price DOUBLE PRECISION"
            ))
            await conn.execute(text(
                "ALTER TABLE product_profiles ADD COLUMN IF NOT EXISTS shopee_product_id VARCHAR(255)"
            ))
            
            # PurchaseItemVariant columns
            await conn.execute(text(
                "ALTER TABLE purchase_item_variant ADD COLUMN IF NOT EXISTS margin_no_difal DOUBLE PRECISION DEFAULT 0.0"
            ))
            await conn.execute(text(
                "ALTER TABLE purchase_item_variant ADD COLUMN IF NOT EXISTS margin_no_difal_percent DOUBLE PRECISION DEFAULT 0.0"
            ))
            await conn.execute(text(
                "ALTER TABLE purchase_item_variant ADD COLUMN IF NOT EXISTS sku TEXT"
            ))
            
            await conn.execute(text(
                "ALTER TABLE purchase_definitive_cost ADD COLUMN IF NOT EXISTS dynamic_costs JSONB DEFAULT '{}'::jsonb"
            ))
            # Task boards were introduced after some databases had already
            # been created by SQLModel. Keep startup compatible until the
            # Alembic revision is applied in every environment.
            await conn.execute(text(
                "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS board_id INTEGER"
            ))
            await conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_tasks_board_id ON tasks (board_id)"
            ))
            
            print("[DB INIT] PostgreSQL sale_items + sales columns ensured.")

        if use_legacy_schema_sync and settings.DATABASE_URL.startswith("sqlite:///"):
            # Ensure essential columns for core tables if they were created before being SQLModel managed
            # (Keeping only high-risk legacy migrations if any, but clean SQLModel usually handles this)
            try:
                await conn.execute(text("ALTER TABLE financial_postings ADD COLUMN competence_date DATE"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE ad_spend ADD COLUMN ads_consolidated_at DATETIME"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE ad_spend ADD COLUMN ads_group_id INTEGER"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE ad_spend ADD COLUMN add_to_cart INTEGER DEFAULT 0"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE ads_plans ADD COLUMN ads_group_id INTEGER"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE ads_daily_snapshots ADD COLUMN ads_group_id INTEGER"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE ads_allocation_audit ADD COLUMN ads_group_id INTEGER"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE product_profiles ADD COLUMN is_hidden BOOLEAN DEFAULT FALSE"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE product_profiles ADD COLUMN cost_price DOUBLE PRECISION"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE product_profiles ADD COLUMN shopee_product_id VARCHAR(255)"))
            except Exception:
                pass
            try:
                await conn.execute(text("ALTER TABLE ads_product_groups ADD COLUMN shopee_product_id VARCHAR(255)"))
            except Exception:
                pass
            
            try:
                await conn.execute(text("ALTER TABLE purchase_item_variant ADD COLUMN margin_no_difal DOUBLE PRECISION DEFAULT 0.0"))
            except Exception:
                pass
            
            try:
                await conn.execute(text("ALTER TABLE purchase_item_variant ADD COLUMN margin_no_difal_percent DOUBLE PRECISION DEFAULT 0.0"))
            except Exception:
                pass
            
            try:
                await conn.execute(text("ALTER TABLE purchase_item_variant ADD COLUMN sku TEXT"))
            except Exception:
                pass
                
            try:
                await conn.execute(text("ALTER TABLE purchase_definitive_cost ADD COLUMN dynamic_costs JSON DEFAULT '{}'"))
            except Exception:
                pass

            try:
                await conn.execute(text("ALTER TABLE tasks ADD COLUMN board_id INTEGER"))
            except Exception:
                pass
            try:
                await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_tasks_board_id ON tasks (board_id)"))
            except Exception:
                pass

        if settings.DATABASE_URL.startswith("sqlite"):
            await conn.execute(text("""
                CREATE TABLE IF NOT EXISTS "user" (
                    id TEXT PRIMARY KEY,
                    name TEXT,
                    email TEXT UNIQUE,
                    "emailVerified" BOOLEAN,
                    "createdAt" DATETIME,
                    "updatedAt" DATETIME,
                    role_id INTEGER,
                    image TEXT,
                    nickname TEXT
                )
            """))


    # Seed Initial Config and ensure company schemas are updated
    async with async_session_factory() as session:
        from sqlmodel import select
        from app.core.company import Company, UserCompany
        from app.modules.organization.capabilities import ensure_default_capabilities
        import os
        
        # Get all companies
        companies_stmt = select(Company).where(Company.is_active == True)
        companies_res = await session.execute(companies_stmt)
        active_companies = list(companies_res.scalars().all())

        if not active_companies:
            print("[DB INIT] No active companies found. Creating default AnimoShop company...")
            default_company = Company(
                id=1,
                slug="animoshop",
                name="AnimoShop Dev",
                trading_name="AnimoShop",
                erp_server=os.getenv("DB_SERVER", "erp.ambarxcall.com.br"),
                erp_database=os.getenv("DB_NAME", "AmbarAnimoShop"),
                erp_user=os.getenv("DB_USER", "animoshop"),
                erp_password=os.getenv("DB_PASSWORD", "animo*shop1234"),
                erp_driver=os.getenv("DB_DRIVER", "SQL Server"),
                schema_name="company_animoshop",
                is_active=True
            )
            session.add(default_company)
            await session.commit()
            active_companies = [default_company]

            # Ensure default user_companies mapping exists
            user_company_link = UserCompany(
                user_id="dev_user_fixed_id",
                company_id=1,
                role="Admin",
                is_default=True
            )
            session.add(user_company_link)
            await session.commit()

        # Keep the capability catalog available for the organization admin
        # UI. Definitions are additive and never overwrite custom metadata.
        await ensure_default_capabilities(session)
        
        # 1. Ensure all company schemas have the latest tables and columns
        schemas_to_sync = ["public"] + [c.schema_name for c in active_companies if c.schema_name and c.schema_name != "public"]
        
        for schema in set(schemas_to_sync):
            if schema != "public":
                print(f"[DB INIT] Ensuring schema {schema} is up to date...")
                await create_company_schema(schema)
            
            # Ensure recent columns exist in financial_postings (Manual Migrations)
            if use_legacy_schema_sync and settings.DATABASE_URL.startswith("postgresql"):
                from sqlalchemy import text
                async with async_engine.begin() as conn:
                    print(f"[DB INIT] Syncing columns for {schema}.financial_postings...")
                    await conn.execute(text(f"SET search_path TO {schema}"))
                    
                    # Columns added recently to FinancialPosting
                    columns_to_add = [
                        ("category_id", "INTEGER"),
                        ("dre_subcategory", "TEXT"),
                        ("competence_date", "DATE"),
                        ("recurrence_id", "TEXT"),
                        ("recurrence_period", "TEXT"),
                        ("payment_date", "DATE"),
                        ("fines", "NUMERIC(12, 2)"),
                        ("interest", "NUMERIC(12, 2)"),
                    ]
                    
                    for col_name, col_type in columns_to_add:
                        try:
                            # Postgres 9.6+ supports ADD COLUMN IF NOT EXISTS
                            await conn.execute(text(f"ALTER TABLE financial_postings ADD COLUMN IF NOT EXISTS {col_name} {col_type}"))
                        except Exception:
                            # If table doesn't exist yet, it's fine, create_all will handle it
                            pass

                    try:
                        await conn.execute(text(
                            "CREATE INDEX IF NOT EXISTS ix_financial_postings_category_id ON financial_postings (category_id)"
                        ))
                    except Exception:
                        pass
        
        # 2. Seed Initial Config
        initial_configs = [
            {"key": "tax_percent", "value": "10.85", "description": "Impostos (ex: 10.85% → divide por 100 no código)"},
            {"key": "commission_percent", "value": "16.12", "description": "Comissão marketplace (ex: 16.12%)"},
            {"key": "freight_percent", "value": "5.61", "description": "Frete (ex: 5.61%)"},
            {"key": "logistics_fixed_per_order", "value": "2.56", "description": "Custo fixo logístico por pedido (ex: R$ 2,56 p/ embalagem e etiqueta)"},
            {"key": "logistics_fixed_per_item", "value": "1.60", "description": "Custo logístico variável por item (ex: R$ 1,60 p/ picking)"},
            {"key": "fixed_cost_unit", "value": "5.0", "description": "Custo Fixo por Unidade (R$)"},
            {"key": "freight_unit", "value": "8.91", "description": "Frete Médio por Unidade (R$)"},
        ]
        
        for company in active_companies:
            for cfg in initial_configs:
                stmt = select(AppConfig).where(AppConfig.key == cfg["key"], AppConfig.company_id == company.id)
                res = await session.execute(stmt)
                if not res.scalars().first():
                    session.add(AppConfig(**cfg, company_id=company.id))
        
        await session.commit()

    # Migrate existing Sale.items JSON → sale_items table (idempotent)
    await _migrate_sale_items_from_json()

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



def read_erp_polars(query: str, raise_on_error: bool = True) -> pl.DataFrame:
    """
    Execute a read-only query against the ERP SQL Server database.
    Uses pymssql (pure Python, works on Linux/Render without ODBC drivers).
    """
    import pymssql

    creds = _get_erp_credentials()
    try:
        conn = pymssql.connect(
            server=creds["server"],
            user=creds["user"],
            password=creds["password"],
            database=creds["database"],
            login_timeout=15,
            timeout=60,
        )
        cursor = conn.cursor(as_dict=True)
        cursor.execute(query)
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        return pl.DataFrame(rows) if rows else pl.DataFrame()
    except Exception as e:
        print(f"[ERP] Connection error: {e}")
        if raise_on_error:
            raise RuntimeError(f"ERP query failed: {e}") from e
        return pl.DataFrame()



def read_erp_polars_partitioned(
    query: str,
    partition_on: str,
    partition_num: int = 4
) -> pl.DataFrame:
    """
    Execute a partitioned read for very large tables.
    Splits the query across multiple threads for parallel loading.
    
    Args:
        query: SQL SELECT statement (must include partition column)
        partition_on: Column name to partition by (e.g., "Id", "Data")
        partition_num: Number of parallel partitions (default: 4)
        
    Returns:
        pl.DataFrame with query results
    """
    import connectorx as cx
    
    # Fetch dynamic URL connection string
    conn_str = _get_erp_connection_string(format_type="url")
    
    return cx.read_sql(
        conn=conn_str,
        query=query,
        partition_on=partition_on,
        partition_num=partition_num,
        return_type="polars"
    )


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
        _sync_kwargs = {"echo": False, "pool_pre_ping": True}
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
