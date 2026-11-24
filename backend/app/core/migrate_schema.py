"""CLI and runtime utility for schema synchronization and DDL migrations.

Extracted from startup init_db to guarantee instantaneous application boots (<1s)
without bombarding the database with hundreds of redundant DDL queries on every container restart.
Usage:
    python -m app.core.migrate_schema
"""

from __future__ import annotations

import asyncio
import structlog
from sqlalchemy import text
from sqlmodel import SQLModel, select

from app.core.config import settings
from app.core.database import (
    async_engine,
    async_session_factory,
    create_company_schema,
    register_sqlmodel_metadata,
)
from app.core.company import Company
from app.modules.organization.capabilities import ensure_default_capabilities

log = structlog.get_logger("migrate_schema")


async def run_schema_sync() -> None:
    """Execute complete schema synchronization and inline DDL migrations."""
    log.info("migrate_schema.register_metadata")
    register_sqlmodel_metadata()

    log.info("migrate_schema.sync_tables")
    async with async_engine.begin() as conn:
        if settings.DATABASE_URL.startswith("postgresql"):
            await conn.execute(text("SET search_path TO public"))
        await conn.run_sync(SQLModel.metadata.create_all)

        if settings.DATABASE_URL.startswith("postgresql"):
            # PostgreSQL inline migrations — ADD COLUMN IF NOT EXISTS is idempotent
            pg_sales_cols = [
                ("real_freight", "DOUBLE PRECISION"),
                ("marketplace_order_id", "TEXT"),
                ("consolidated_at", "TIMESTAMP"),
            ]
            for col, col_type in pg_sales_cols:
                await conn.execute(text(f"ALTER TABLE sales ADD COLUMN IF NOT EXISTS {col} {col_type}"))

            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_sale_items_sale_id ON sale_items (sale_id)"))
            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_sale_items_company_id ON sale_items (company_id)"))
            await conn.execute(text("UPDATE sales SET channel = TRIM(channel) WHERE channel != TRIM(channel)"))

            pg_extra_cols = [
                ('"user"', "nickname", "TEXT"),
                ("ad_spend", "ads_consolidated_at", "TIMESTAMP"),
                ("ad_spend", "ads_group_id", "INTEGER"),
                ("ad_spend", "add_to_cart", "INTEGER DEFAULT 0"),
                ("ads_plans", "ads_group_id", "INTEGER"),
                ("ads_daily_snapshots", "ads_group_id", "INTEGER"),
                ("ads_allocation_audit", "ads_group_id", "INTEGER"),
                ("product_profiles", "is_hidden", "BOOLEAN DEFAULT FALSE"),
                ("product_profiles", "is_virtual_kit", "BOOLEAN DEFAULT FALSE"),
                ("product_profiles", "cost_price", "DOUBLE PRECISION"),
                ("product_profiles", "shopee_product_id", "VARCHAR(255)"),
                ("product_profiles", "tiktok_product_id", "VARCHAR(255)"),
                ("product_profiles", "ml_product_id", "VARCHAR(255)"),
                ("ads_product_groups", "tiktok_product_id", "VARCHAR(255)"),
                ("ads_product_groups", "ml_product_id", "VARCHAR(255)"),
                ("purchase_item_variant", "margin_no_difal", "DOUBLE PRECISION DEFAULT 0.0"),
                ("purchase_item_variant", "margin_no_difal_percent", "DOUBLE PRECISION DEFAULT 0.0"),
                ("purchase_item_variant", "sku", "TEXT"),
                ("purchase_definitive_cost", "dynamic_costs", "JSONB DEFAULT '{}'::jsonb"),
                ("tasks", "board_id", "INTEGER"),
            ]
            for tbl, col, col_type in pg_extra_cols:
                try:
                    await conn.execute(text(f"ALTER TABLE {tbl} ADD COLUMN IF NOT EXISTS {col} {col_type}"))
                except Exception as exc:
                    log.warning("migrate_schema.column_notice", table=tbl, column=col, error=str(exc))

            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_tasks_board_id ON tasks (board_id)"))
            log.info("migrate_schema.core_columns_ensured")

    async with async_session_factory() as session:
        # Keep capabilities updated
        await ensure_default_capabilities(session)

        # Sync company schemas
        companies_stmt = select(Company).where(Company.is_active == True)
        companies_res = await session.execute(companies_stmt)
        active_companies = list(companies_res.scalars().all())

        schemas_to_sync = ["public"] + [c.schema_name for c in active_companies if c.schema_name and c.schema_name != "public"]
        for schema in set(schemas_to_sync):
            if schema != "public":
                log.info("migrate_schema.sync_company_schema", schema=schema)
                await create_company_schema(schema)

            if settings.DATABASE_URL.startswith("postgresql"):
                async with async_engine.begin() as conn:
                    await conn.execute(text(f"SET search_path TO {schema}"))
                    financial_cols = [
                        ("category_id", "INTEGER"),
                        ("dre_subcategory", "TEXT"),
                        ("competence_date", "DATE"),
                        ("recurrence_id", "TEXT"),
                        ("recurrence_period", "TEXT"),
                        ("payment_date", "DATE"),
                        ("fines", "NUMERIC(12, 2)"),
                        ("interest", "NUMERIC(12, 2)"),
                    ]
                    for col_name, col_type in financial_cols:
                        try:
                            await conn.execute(text(f"ALTER TABLE financial_postings ADD COLUMN IF NOT EXISTS {col_name} {col_type}"))
                        except Exception:
                            pass

    log.info("migrate_schema.completed")


def main() -> None:
    asyncio.run(run_schema_sync())


if __name__ == "__main__":
    main()
