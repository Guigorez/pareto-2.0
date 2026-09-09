"""Add total_items, total_cmv, and total_difal to daily_summary table.

Revision ID: 20260909120000
Revises: 20260908120000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "20260909120000"
down_revision: Union[str, Sequence[str], None] = "20260908120000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [col["name"] for col in inspector.get_columns("daily_summary")]

    if "total_items" not in columns:
        op.add_column(
            "daily_summary",
            sa.Column("total_items", sa.Integer(), nullable=False, server_default="0"),
        )
    if "total_cmv" not in columns:
        op.add_column(
            "daily_summary",
            sa.Column("total_cmv", sa.Float(), nullable=False, server_default="0.0"),
        )
    if "total_difal" not in columns:
        op.add_column(
            "daily_summary",
            sa.Column("total_difal", sa.Float(), nullable=False, server_default="0.0"),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [col["name"] for col in inspector.get_columns("daily_summary")]

    if "total_difal" in columns:
        op.drop_column("daily_summary", "total_difal")
    if "total_cmv" in columns:
        op.drop_column("daily_summary", "total_cmv")
    if "total_items" in columns:
        op.drop_column("daily_summary", "total_items")
