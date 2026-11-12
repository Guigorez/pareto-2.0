from logging.config import fileConfig

from sqlalchemy import engine_from_config
from sqlalchemy import pool

from alembic import context

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
# This line sets up loggers basically.
if config.config_file_name is not None:
    fileConfig(config.config_file_name, disable_existing_loggers=False)

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlmodel import SQLModel

from app.modules.auth.models import *
from app.modules.config.models import *
from app.modules.finance.models import *
from app.modules.finance.marketplace.models import *
from app.modules.inventory.models import *
from app.modules.forecasting.models import *
from app.modules.purchase.models import *
from app.modules.refunds.models import *
from app.modules.sales.models import *
from app.modules.tasks.models import *
from app.modules.tasks.focus_models import *
from app.modules.tasks.workflow_models import *
from app.modules.organization.models import *
from app.modules.audit.models import *
from app.modules.mercado_livre.models import *
from app.modules.rma.models import *
from app.modules.home.models import *
from app.core.company import Company, UserCompany

target_metadata = SQLModel.metadata

# other values from the config, defined by the needs of env.py,
# can be acquired:
# my_important_option = config.get_main_option("my_important_option")
# ... etc.


from app.core.config import settings

def get_sync_url():
    """Convert async DATABASE_URL or neon URL to sync format for Alembic."""
    url = settings.DATABASE_URL
    if url.startswith("sqlite+aiosqlite://"):
        url = url.replace("sqlite+aiosqlite://", "sqlite://", 1)
    elif url.startswith("postgresql+asyncpg://"):
        url = url.replace("postgresql+asyncpg://", "postgresql://")
    elif url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://")
    # Clean up sslmode for psycopg2 if needed, though psycopg2 supports it
    return url

def include_object(object, name, type_, reflected, compare_to):
    if type_ == "table" and name in ("user", "session", "account", "verification"):
        return False
    return True

def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    url = get_sync_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    """
    configuration = config.get_section(config.config_ini_section)
    if configuration:
        configuration["sqlalchemy.url"] = get_sync_url()
        
    connectable = engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection, 
            target_metadata=target_metadata,
            include_object=include_object,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
