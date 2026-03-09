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

import re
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

# =============================================================================
# 1. APP DATABASE - ASYNC ENGINE (CRUD Operations)
# =============================================================================

def validate_schema_name(schema_name: str) -> str:
    """
    Validates a PostgreSQL schema name to prevent SQL injection.
    Schema names cannot be easily parameterized in standard SQL (like search_path).
    This function enforces a strict whitelist.
    """
    if not schema_name:
        raise ValueError("Schema name cannot be empty")

    # Allow only alphanumeric characters and underscores
    if not re.match(r"^[a-zA-Z0-9_]+$", schema_name):
        raise ValueError(f"Invalid schema name: '{schema_name}'. Only alphanumeric characters and underscores are allowed.")

    return schema_name

def _get_async_database_url() -> str:
    """Convert DATABASE_URL to async-compatible format."""
    url = settings.DATABASE_URL
    
    if url.startswith("sqlite:///"):
        # SQLite: sqlite:/// -> sqlite+aiosqlite:///
        return url.replace("sqlite:///", "sqlite+aiosqlite:///")
    elif url.startswith("postgresql://"):
        # PostgreSQL: postgresql:// -> postgresql+asyncpg://
        return url.replace("postgresql://", "postgresql+asyncpg://")
    elif url.startswith("postgresql+asyncpg://"):
        # Already async
        return url
    else:
        # Fallback: return as-is
        return url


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
    async_engine = create_async_engine(
        _async_url,
        echo=False,
        pool_pre_ping=True
    )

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
    # Validate the schema name to prevent SQL Injection
    valid_schema = validate_schema_name(schema_name)

    async with async_session_factory() as session:
        try:
            if settings.DATABASE_URL.startswith("postgresql"):
                from sqlalchemy import text
                # Set the search path to the company's schema and public
                await session.execute(text(f"SET search_path TO {valid_schema}, public"))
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
    # Validate the schema name to prevent SQL Injection
    valid_schema = validate_schema_name(schema_name)

    if not settings.DATABASE_URL.startswith("postgresql"):
        print(f"[DB] Skipping schema creation for {valid_schema} (Not PostgreSQL)")
        return
        
    from sqlalchemy import text
    from sqlmodel import SQLModel
    
    async with async_engine.begin() as conn:
        # Create the schema
        await conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {valid_schema}"))
        # Temporarily set search_path to the new schema to create tables there
        await conn.execute(text(f"SET search_path TO {valid_schema}"))
        # Create all tables (this will create them in the active schema)
        await conn.run_sync(SQLModel.metadata.create_all)
        # Reset search_path
        await conn.execute(text("SET search_path TO public"))



async def init_db():
    """
    Initialize database tables.
    Called on application startup.
    """
    # Import SQLModel models to register them with metadata
    from sqlmodel import SQLModel

    from app.core.company import Company, UserCompany  # noqa: F401
    from app.modules.auth.models import Role, RolePermission  # noqa: F401
    from app.modules.config.models import AppConfig
    from app.modules.finance.models import (  # noqa: F401
        FinancialCategory,
        FinancialPosting,
    )
    from app.modules.inventory.models import Inventory, InventoryHistory  # noqa: F401
    from app.modules.notifications.models import Notification  # noqa: F401
    from app.modules.purchase.models import (  # noqa: F401
        ImportCost,
        NcmTax,
        OperationNote,
        PurchaseItem,
        PurchaseOrder,
        SiscomexTax,
    )
    from app.modules.refunds.models import Refund  # noqa: F401
    from app.modules.sales.models import (  # noqa: F401
        DailySummary,
        GoalProduct,
        Sale,
        SaleItem,
        SmartGoal,
    )


    async with async_engine.begin() as conn:
        # Create SQLModel tables (registered above) in the public schema
        if settings.DATABASE_URL.startswith("postgresql"):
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
            print("[DB INIT] PostgreSQL sale_items + sales columns ensured.")

        if settings.DATABASE_URL.startswith("sqlite:///"):
            # Check sales table
            result = await conn.exec_driver_sql("PRAGMA table_info(sales)")
            existing_sales_cols = {row[1] for row in result.fetchall()}
            if "total_cost" not in existing_sales_cols:
                await conn.exec_driver_sql("ALTER TABLE sales ADD COLUMN total_cost REAL DEFAULT 0.0")
            if "uf" not in existing_sales_cols:
                await conn.exec_driver_sql("ALTER TABLE sales ADD COLUMN uf TEXT")
            if "city" not in existing_sales_cols:
                await conn.exec_driver_sql("ALTER TABLE sales ADD COLUMN city TEXT")
            if "gender" not in existing_sales_cols:
                await conn.exec_driver_sql("ALTER TABLE sales ADD COLUMN gender TEXT")
            if "freight_value" not in existing_sales_cols:
                await conn.exec_driver_sql("ALTER TABLE sales ADD COLUMN freight_value REAL DEFAULT 0.0")
            if "real_freight" not in existing_sales_cols:
                await conn.exec_driver_sql("ALTER TABLE sales ADD COLUMN real_freight REAL")
            if "marketplace_order_id" not in existing_sales_cols:
                await conn.exec_driver_sql("ALTER TABLE sales ADD COLUMN marketplace_order_id TEXT")
            if "consolidated_at" not in existing_sales_cols:
                await conn.exec_driver_sql("ALTER TABLE sales ADD COLUMN consolidated_at DATETIME")
            # Normalize trailing spaces in channel (one-time, idempotent)
            await conn.exec_driver_sql(
                "UPDATE sales SET channel = TRIM(channel) WHERE channel != TRIM(channel)"
            )
            
            # Check tasks table
            result = await conn.exec_driver_sql("PRAGMA table_info(tasks)")
            existing_tasks_cols = {row[1] for row in result.fetchall()}
            
            missing_tasks_cols = {
                "visibility_scope": "TEXT DEFAULT 'individual'",
                "owner_id": "INTEGER",
                "team_id": "INTEGER",
                "edit_lock_user_id": "INTEGER",
                "edit_lock_at": "DATETIME",
                "assignees": "TEXT DEFAULT '[]'",
                "subtasks": "TEXT DEFAULT '[]'"
            }
            
            for col, col_type in missing_tasks_cols.items():
                if col not in existing_tasks_cols:
                    await conn.exec_driver_sql(f"ALTER TABLE tasks ADD COLUMN {col} {col_type}")

            # Check financial_postings table
            try:
                result = await conn.exec_driver_sql("PRAGMA table_info(financial_postings)")
                existing_finance_cols = {row[1] for row in result.fetchall()}
                
                missing_finance_cols = {
                    "recurrence_id": "TEXT",
                    "recurrence_period": "TEXT",
                    "fines": "REAL DEFAULT 0.0",
                    "interest": "REAL DEFAULT 0.0"
                }
                
                for col, col_type in missing_finance_cols.items():
                    if col not in existing_finance_cols:
                        await conn.exec_driver_sql(f"ALTER TABLE financial_postings ADD COLUMN {col} {col_type}")

                # Add dre_subcategory column
                if "dre_subcategory" not in existing_finance_cols:
                    await conn.exec_driver_sql(
                        "ALTER TABLE financial_postings ADD COLUMN dre_subcategory TEXT"
                    )
                    print("[DB INIT] Added financial_postings.dre_subcategory column.")

                # Migrate category (text) -> category_id (FK to financial_categories)
                if "category_id" not in existing_finance_cols:
                    print("[DB INIT] Migrating financial_postings.category -> category_id ...")
                    await conn.exec_driver_sql(
                        "ALTER TABLE financial_postings ADD COLUMN category_id INTEGER"
                    )

                    # Backfill: insert distinct (company_id, category) into financial_categories
                    # then update category_id on each posting
                    if "category" in existing_finance_cols:
                        from datetime import datetime
                        from datetime import timezone as tz
                        now_str = datetime.now(tz.utc).strftime("%Y-%m-%d %H:%M:%S")

                        distinct = await conn.exec_driver_sql(
                            "SELECT DISTINCT company_id, category FROM financial_postings "
                            "WHERE category IS NOT NULL AND category != ''"
                        )
                        rows = distinct.fetchall()

                        for company_id, cat_name in rows:
                            await conn.exec_driver_sql(
                                "INSERT OR IGNORE INTO financial_categories "
                                "(company_id, name, color, created_at, updated_at) "
                                "VALUES (?, ?, '#64748b', ?, ?)",
                                (company_id, cat_name, now_str, now_str)
                            )

                        await conn.exec_driver_sql(
                            "UPDATE financial_postings "
                            "SET category_id = ("
                            "  SELECT fc.id FROM financial_categories fc "
                            "  WHERE fc.company_id = financial_postings.company_id "
                            "  AND fc.name = financial_postings.category"
                            ") "
                            "WHERE category IS NOT NULL AND category != ''"
                        )
                        print(f"[DB INIT] category_id backfill complete ({len(rows)} distinct categories migrated).")
            except Exception as e:
                print(f"[DB INIT] Error migrating financial_postings: {e}")

            # Check purchase_item table
            try:
                result = await conn.exec_driver_sql("PRAGMA table_info(purchase_item)")
                existing_item_cols = {row[1] for row in result.fetchall()}
                
                new_item_cols = {
                    "photo_url": "TEXT",
                    "description": "TEXT",
                    "supplier": "TEXT",
                    "exporter": "TEXT",
                    "products_value_brl": "REAL DEFAULT 0.0",
                    "fob_30_percent": "REAL DEFAULT 0.0",
                    "fob_70_percent": "REAL DEFAULT 0.0",
                    "payment_exw": "REAL DEFAULT 0.0",
                    "payment_est": "REAL DEFAULT 0.0",
                    "payment_100_usd": "REAL DEFAULT 0.0",
                    "total_payment": "REAL DEFAULT 0.0",
                    "payment_percent": "REAL DEFAULT 0.0",
                    "enter_invoice": "REAL DEFAULT 0.0",
                    "enter_invoice_percent": "REAL DEFAULT 0.0",
                    "coaching_cost": "REAL DEFAULT 0.0",
                    "fca_cost": "REAL DEFAULT 0.0",
                    "total_extra_cost": "REAL DEFAULT 0.0",
                    "real_total_import_cost": "REAL DEFAULT 0.0",
                    "our_price": "REAL DEFAULT 0.0",
                    "difal_venda_cost": "REAL DEFAULT 0.0",
                    "icms_venda_cost": "REAL DEFAULT 0.0",
                    "pis_cofins_venda_cost": "REAL DEFAULT 0.0",
                    "shopee_cost": "REAL DEFAULT 0.0",
                    "shopee_coupon_cost": "REAL DEFAULT 0.0",
                    "other_sales_cost": "REAL DEFAULT 0.0",
                    "margin_contribution_percent": "REAL DEFAULT 0.0",
                    "icms_acre_cost": "REAL DEFAULT 0.0",
                    "pis_cofins_acre_cost": "REAL DEFAULT 0.0",
                    "pis_cofins_shopee_cost": "REAL DEFAULT 0.0",
                    "inland_freight_cost": "REAL DEFAULT 0.0",
                    "ipi_acre_cost": "REAL DEFAULT 0.0",
                    "margin_net_percent": "REAL DEFAULT 0.0",
                    "difal_cost": "REAL DEFAULT 0.0",
                    "margin_no_difal": "REAL DEFAULT 0.0",
                    "margin_no_difal_percent": "REAL DEFAULT 0.0",
                    "markup": "REAL DEFAULT 0.0",
                    "margin_contribution": "REAL DEFAULT 0.0",
                    "margin_net": "REAL DEFAULT 0.0"
                }
                
                for col, col_type in new_item_cols.items():
                    if col not in existing_item_cols:
                        await conn.exec_driver_sql(f"ALTER TABLE purchase_item ADD COLUMN {col} {col_type}")
            except Exception as e:
                print(f"[DB INIT] Error migrating purchase_item: {e}")

            # Check purchase_order table
            try:
                result = await conn.exec_driver_sql("PRAGMA table_info(purchase_order)")
                existing_order_cols = {row[1] for row in result.fetchall()}
                
                new_order_cols = {
                    "operation_id": "INTEGER",
                    "total_products_value": "REAL DEFAULT 0.0",
                    "total_freight": "REAL DEFAULT 0.0",
                    "total_insurance": "REAL DEFAULT 0.0",
                    "total_cif": "REAL DEFAULT 0.0",
                    "total_ii": "REAL DEFAULT 0.0",
                    "total_ipi": "REAL DEFAULT 0.0",
                    "total_pis": "REAL DEFAULT 0.0",
                    "total_cofins": "REAL DEFAULT 0.0",
                    "total_siscomex": "REAL DEFAULT 0.0",
                    "total_di_taxes": "REAL DEFAULT 0.0",
                    "total_handling": "REAL DEFAULT 0.0",
                    "total_import_cost": "REAL DEFAULT 0.0",
                    "final_total_cost": "REAL DEFAULT 0.0"
                }

                for col, col_type in new_order_cols.items():
                    if col not in existing_order_cols:
                        await conn.exec_driver_sql(f"ALTER TABLE purchase_order ADD COLUMN {col} {col_type}")
            except Exception as e:
                print(f"[DB INIT] Error migrating purchase_order: {e}")

            # Check purchase_operation_notes table
            try:
                result = await conn.exec_driver_sql("PRAGMA table_info(purchase_operation_notes)")
                existing_notes_cols = {row[1] for row in result.fetchall()}
                
                if not existing_notes_cols:
                    await conn.exec_driver_sql("""
                        CREATE TABLE purchase_operation_notes (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            operation_id INTEGER NOT NULL,
                            author_id TEXT NOT NULL,
                            author_name TEXT NOT NULL,
                            content TEXT NOT NULL,
                            mentions TEXT DEFAULT '[]',
                            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                            FOREIGN KEY(operation_id) REFERENCES purchase_import_operation(id)
                        )
                    """)
                    await conn.exec_driver_sql("CREATE INDEX ix_purchase_operation_notes_operation_id ON purchase_operation_notes (operation_id)")
            except Exception as e:
                print(f"[DB INIT] Error migrating purchase_operation_notes: {e}")

            # Check users table
            try:
                result = await conn.exec_driver_sql("PRAGMA table_info(users)")
                existing_user_cols = {row[1] for row in result.fetchall()}
                
                missing_user_cols = {
                    "is_superuser": "BOOLEAN DEFAULT 0",
                    "role_id": "INTEGER",
                    "avatar_base64": "TEXT"
                }
                
                for col, col_type in missing_user_cols.items():
                    if col not in existing_user_cols:
                        await conn.exec_driver_sql(f"ALTER TABLE users ADD COLUMN {col} {col_type}")
            except Exception as e:
                print(f"[DB INIT] Error migrating users: {e}")


    # Seed Initial Config for all companies
    async with async_session_factory() as session:
        from sqlmodel import select

        from app.core.company import Company
        
        # Get all companies
        companies_stmt = select(Company).where(Company.is_active == True)
        companies_res = await session.execute(companies_stmt)
        active_companies = companies_res.scalars().all()
        
        initial_configs = [
            {"key": "taxes_percent", "value": "0.108", "description": "Impostos (ex: 10.8%)"},
            {"key": "fees_percent", "value": "0.15", "description": "Taxas Adicionais (ex: 15%)"},
            {"key": "marketing_percent", "value": "0.196", "description": "Custo de Marketing (ex: 19.6%)"},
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
    Idempotent — skips sales that already have rows in sale_items.
    Runs at startup; fast if already done (COUNT check per batch).
    """
    import json as _json

    from app.modules.inventory.cost_overrides import get_cost_for_sku

    BATCH = 500

    async with async_session_factory() as session:
        try:
            already_done = (await session.execute(
                text("SELECT COUNT(DISTINCT sale_id) FROM sale_items")
            )).scalar() or 0

            total_sales = (await session.execute(
                text("SELECT COUNT(*) FROM sales WHERE items != '[]' AND items IS NOT NULL")
            )).scalar() or 0

            if already_done >= total_sales:
                print(f"[DB INIT] sale_items migration: already complete ({already_done} sales).")
                return

            print(f"[DB INIT] Migrating sale_items from JSON: {total_sales - already_done} sales to process...")

            offset = 0
            migrated = 0
            while True:
                rows = (await session.execute(
                    text(
                        "SELECT id, company_id, items FROM sales "
                        "WHERE items != '[]' AND items IS NOT NULL "
                        "AND id NOT IN (SELECT DISTINCT sale_id FROM sale_items) "
                        "LIMIT :limit OFFSET :offset"
                    ),
                    {"limit": BATCH, "offset": offset}
                )).fetchall()

                if not rows:
                    break

                params = []
                for sale_id, company_id, items_json in rows:
                    try:
                        items = _json.loads(items_json) if isinstance(items_json, str) else (items_json or [])
                    except Exception:
                        items = []

                    for item in items:
                        code = str(item.get("code") or "").strip() or None
                        qty = float(item.get("quantity") or 0)
                        price = float(item.get("price") or 0)
                        raw_cost = float(item.get("cost") or item.get("cost_price") or 0)
                        cost = get_cost_for_sku(code, raw_cost)
                        params.append({
                            "sale_id": sale_id,
                            "company_id": company_id,
                            "code": code,
                            "name": (item.get("name") or "").strip() or None,
                            "quantity": qty,
                            "price": price,
                            "cost": cost,
                            "real_commission": None,
                            "consolidated_at": None,
                            "consolidation_upload_id": None,
                        })

                if params:
                    await session.execute(
                        text("""
                            INSERT INTO sale_items
                                (sale_id, company_id, code, name, quantity, price, cost,
                                 real_commission, consolidated_at, consolidation_upload_id)
                            VALUES
                                (:sale_id, :company_id, :code, :name, :quantity, :price, :cost,
                                 :real_commission, :consolidated_at, :consolidation_upload_id)
                        """),
                        params
                    )
                    await session.commit()
                    migrated += len(rows)
                    print(f"[DB INIT] sale_items migration: {migrated}/{total_sales} sales processed...")

                offset += BATCH

            print(f"[DB INIT] sale_items migration complete. {migrated} sales processed.")
        except Exception as e:
            await session.rollback()
            print(f"[DB INIT] sale_items migration error (non-fatal): {e}")



# =============================================================================
# 2. ERP DATABASE - POLARS ENGINE (Analytics Reads)
# =============================================================================

def _get_erp_connection_string(format_type: str = "odbc") -> str:
    """
    Build SQL Server ODBC connection string dynamically from the request context.
    format_type: "odbc" (for pyodbc) or "url" (for ConnectorX/SQLAlchemy)
    """
    from app.core.context import company_context
    company = company_context.get()
    
    if not company:
        raise ValueError("Contexto de empresa não encontrado. Não é possível conectar ao ERP.")

    server = company.get("erp_server")
    database = company.get("erp_database")
    user = company.get("erp_user")
    password = company.get("erp_password")
    driver = company.get("erp_driver", "ODBC Driver 17 for SQL Server")

    password_encoded = quote_plus(password)
    driver_encoded = quote_plus(driver)
    
    trust_cert = "TrustServerCertificate=yes;" if "ODBC Driver" in driver else ""
    trust_cert_url = "&TrustServerCertificate=yes" if "ODBC Driver" in driver else ""
    
    if format_type == "url":
        return (
            f"mssql://{user}:{password_encoded}@"
            f"{server}/{database}?"
            f"driver={driver_encoded}{trust_cert_url}"
        )
    else:
        return (
            f"DRIVER={{{driver}}};"
            f"SERVER={server};"
            f"DATABASE={database};"
            f"UID={user};"
            f"PWD={password};"
            f"{trust_cert}"
        )



def read_erp_polars(query: str) -> pl.DataFrame:
    """
    Execute a read-only query against the ERP SQL Server database.
    Returns data directly as a Polars DataFrame.
    
    Uses pyodbc (reliable on Windows) and converts to Polars.
    
    Args:
        query: SQL SELECT statement
        
    Returns:
        pl.DataFrame with query results
        
    Example:
        df = read_erp_polars("SELECT * FROM VW_ESTOQUE WHERE Estoque > 0")
        total = df["Estoque"].sum()
    """
    import pyodbc
    
    # Build ODBC connection string
    conn_str = _get_erp_connection_string(format_type="odbc")
    
    try:
        # Connect and execute query
        # timeout=10 sets the login timeout to 10 seconds
        conn = pyodbc.connect(conn_str, timeout=10)
        cursor = conn.cursor()
        cursor.execute(query)
        
        # Get column names
        columns = [column[0] for column in cursor.description]
        
        # Fetch all rows
        rows = cursor.fetchall()
        
        # Convert to Polars DataFrame
        if rows:
            data = {col: [row[i] for row in rows] for i, col in enumerate(columns)}
            df = pl.DataFrame(data)
        else:
            df = pl.DataFrame()
        
        cursor.close()
        conn.close()
        
        return df
        
    except Exception as e:
        print(f"[ERP] Connection error: {e}")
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

# Sync engine for legacy code (to be removed)
_sync_url = settings.DATABASE_URL
if _sync_url.startswith("sqlite"):
    _sync_engine = create_engine(_sync_url, echo=False, connect_args={"check_same_thread": False})
else:
    _sync_engine = create_engine(_sync_url, echo=False, pool_pre_ping=True)

# Also expose as `engine` for SQLModel compatibility
engine = _sync_engine


def get_session():
    """
    DEPRECATED: Use get_async_session() instead.
    Kept for legacy route compatibility during migration.
    """
    with SQLModelSession(_sync_engine) as session:
        yield session


def get_erp_session():
    """
    DEPRECATED: Use read_erp_polars() for analytics queries.
    Legacy get_erp_session is no longer supported in multi-tenant mode natively.
    """
    raise NotImplementedError("Legacy get_erp_session is not supported in multi-tenant mode.")
