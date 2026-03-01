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


async def init_db():
    """
    Initialize database tables.
    Called on application startup.
    """
    # Import SQLModel models to register them with metadata
    from sqlmodel import SQLModel

    from app.modules.auth.models import Role, RolePermission  # noqa: F401
    from app.modules.config.models import AppConfig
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
        SmartGoal,
    )


    async with async_engine.begin() as conn:
        # Create SQLModel tables (registered above)
        await conn.run_sync(SQLModel.metadata.create_all)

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


    # Seed Initial Config
    async with async_session_factory() as session:
        from sqlmodel import select
        
        initial_configs = [
            {"key": "taxes_percent", "value": "0.108", "description": "Impostos (ex: 10.8%)"},
            {"key": "fees_percent", "value": "0.15", "description": "Taxas Adicionais (ex: 15%)"},
            {"key": "marketing_percent", "value": "0.196", "description": "Custo de Marketing (ex: 19.6%)"},
            {"key": "fixed_cost_unit", "value": "5.0", "description": "Custo Fixo por Unidade (R$)"},
            {"key": "freight_unit", "value": "8.91", "description": "Frete Médio por Unidade (R$)"},
        ]
        
        for cfg in initial_configs:
            stmt = select(AppConfig).where(AppConfig.key == cfg["key"])
            res = await session.execute(stmt)
            if not res.scalars().first():
                session.add(AppConfig(**cfg))
        
        await session.commit()


# =============================================================================
# 2. ERP DATABASE - POLARS ENGINE (Analytics Reads)
# =============================================================================

def _get_erp_connection_string() -> str:
    """
    Build SQL Server ODBC connection string for ConnectorX.
    Format: mssql://user:password@server/database?driver=ODBC+Driver+17+for+SQL+Server
    """
    password_encoded = quote_plus(settings.DB_PASSWORD)
    driver_encoded = quote_plus(settings.DB_DRIVER)
    
    # Only append TrustServerCertificate for newer ODBC Drivers (17, 18)
    trust_cert = "&TrustServerCertificate=yes" if "ODBC Driver" in settings.DB_DRIVER else ""
    return (
        f"mssql://{settings.DB_USER}:{password_encoded}@"
        f"{settings.DB_SERVER}/{settings.DB_NAME}?"
        f"driver={driver_encoded}{trust_cert}"
    )


# Cache the connection string
ERP_CONNECTION_STRING = _get_erp_connection_string()


def read_erp_polars(query: str, params: tuple = None) -> pl.DataFrame:
    """
    Execute a read-only query against the ERP SQL Server database.
    Returns data directly as a Polars DataFrame.
    
    Uses pyodbc (reliable on Windows) and converts to Polars.
    
    Args:
        query: SQL SELECT statement
        params: Tuple of parameters for the query
        
    Returns:
        pl.DataFrame with query results
        
    Example:
        df = read_erp_polars("SELECT * FROM VW_ESTOQUE WHERE Estoque > ?", (0,))
        total = df["Estoque"].sum()
    """
    import pyodbc
    
    # Build ODBC connection string
    trust_cert = "TrustServerCertificate=yes;" if "ODBC Driver" in settings.DB_DRIVER else ""
    conn_str = (
        f"DRIVER={{{settings.DB_DRIVER}}};"
        f"SERVER={settings.DB_SERVER};"
        f"DATABASE={settings.DB_NAME};"
        f"UID={settings.DB_USER};"
        f"PWD={settings.DB_PASSWORD};"
        f"{trust_cert}"
    )
    
    try:
        # Connect and execute query
        # timeout=10 sets the login timeout to 10 seconds
        conn = pyodbc.connect(conn_str, timeout=10)
        cursor = conn.cursor()
        if params:
            cursor.execute(query, params)
        else:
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
    
    return cx.read_sql(
        conn=ERP_CONNECTION_STRING,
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


# ERP sync engine (legacy)
_trust_cert_legacy = "TrustServerCertificate=yes;" if "ODBC Driver" in settings.DB_DRIVER else ""
_erp_connection_string = (
    f"DRIVER={{{settings.DB_DRIVER}}};"
    f"SERVER={settings.DB_SERVER};"
    f"DATABASE={settings.DB_NAME};"
    f"UID={settings.DB_USER};"
    f"PWD={settings.DB_PASSWORD};"
    f"{_trust_cert_legacy}"
)
_erp_mssql_url = f"mssql+pyodbc:///?odbc_connect={quote_plus(_erp_connection_string)}"
erp_engine = create_engine(_erp_mssql_url, echo=False, pool_pre_ping=True)


def get_erp_session():
    """
    DEPRECATED: Use read_erp_polars() for analytics queries.
    Kept for legacy route compatibility during migration.
    """
    with SQLModelSession(erp_engine) as session:
        yield session
