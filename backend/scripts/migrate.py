"""Apply the database migrations for the Pareto backend."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect
from sqlmodel import SQLModel

from app.core.config import settings


def alembic_config() -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    return config


def sync_database_url() -> str:
    """Convert the application URL to a driver usable by Alembic/SQLAlchemy."""
    url = settings.DATABASE_URL
    if url.startswith("sqlite+aiosqlite://"):
        return url.replace("sqlite+aiosqlite://", "sqlite://", 1)
    if url.startswith("postgresql+asyncpg://"):
        return url.replace("postgresql+asyncpg://", "postgresql://", 1)
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql://", 1)
    return url


def load_model_metadata() -> None:
    """Register every SQLModel table before bootstrapping a clean database."""
    from app.core.database import register_sqlmodel_metadata

    register_sqlmodel_metadata()


def bootstrap_empty_database() -> bool:
    """Create the current schema when Alembic is used on a brand-new database.

    The historical migration chain predates several SQLModel tables and cannot
    reproduce a clean install by itself.  This branch is deliberately limited
    to a database with no tables; an existing database without alembic_version
    must be reviewed instead of being silently stamped.
    """
    engine = create_engine(sync_database_url())
    try:
        table_names = set(inspect(engine).get_table_names())
        if table_names:
            if "alembic_version" not in table_names:
                raise RuntimeError(
                    "Banco existente sem alembic_version. "
                    "Faça uma auditoria de baseline antes de aplicar migrações."
                )
            return False

        load_model_metadata()
        SQLModel.metadata.create_all(engine)
        sale_items = SQLModel.metadata.tables.get("sale_items")
        if sale_items is not None:
            from sqlalchemy import Index

            Index(
                "uq_sale_items_sale_code",
                sale_items.c.sale_id,
                sale_items.c.code,
                unique=True,
            ).create(engine, checkfirst=True)
        return True
    finally:
        engine.dispose()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "revision",
        nargs="?",
        default="head",
        help="Alembic target revision (default: head).",
    )
    args = parser.parse_args()
    if args.revision == "head" and bootstrap_empty_database():
        command.stamp(alembic_config(), args.revision)
        print("empty database bootstrapped from the current SQLModel schema")
        return 0

    command.upgrade(alembic_config(), args.revision)
    print(f"database migrated to {args.revision}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
