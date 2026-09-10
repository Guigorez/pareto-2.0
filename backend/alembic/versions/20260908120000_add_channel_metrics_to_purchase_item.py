"""Add channel_metrics JSON column to purchase_item table.

Revision ID: 20260908120000
Revises: 20260908000000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "20260908120000"
down_revision: Union[str, Sequence[str], None] = "20260908000000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [col["name"] for col in inspector.get_columns("purchase_item")]

    if "channel_metrics" not in columns:
        op.add_column(
            "purchase_item",
            sa.Column("channel_metrics", sa.JSON(), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [col["name"] for col in inspector.get_columns("purchase_item")]

    if "channel_metrics" in columns:
        op.drop_column("purchase_item", "channel_metrics")
