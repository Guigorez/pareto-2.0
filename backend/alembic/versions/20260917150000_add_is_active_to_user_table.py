"""Add is_active column to user table if not present.

Revision ID: 20260917150000
Revises: 20260909120000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "20260917150000"
down_revision: Union[str, Sequence[str], None] = "20260909120000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "user" in existing_tables:
        existing_cols = {c["name"] for c in inspector.get_columns("user")}
        if "is_active" not in existing_cols:
            op.add_column(
                "user",
                sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=True),
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "user" in existing_tables:
        existing_cols = {c["name"] for c in inspector.get_columns("user")}
        if "is_active" in existing_cols:
            op.drop_column("user", "is_active")
