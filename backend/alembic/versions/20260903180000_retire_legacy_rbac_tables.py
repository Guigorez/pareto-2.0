"""Retire legacy RBAC tables in favor of the canonical organization access foundation.

Revision ID: 20260903180000
Revises: 20260903150000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260903180000"
down_revision: Union[str, Sequence[str], None] = "20260903150000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # Safely retire legacy tables if they exist in older schema instances
    for table_name in ["user_permissions", "user_roles"]:
        if table_name in existing_tables:
            op.drop_table(table_name)


def downgrade() -> None:
    # Irreversible migration: legacy RBAC tables are permanently retired
    pass
