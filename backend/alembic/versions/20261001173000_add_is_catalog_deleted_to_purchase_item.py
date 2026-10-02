"""Add is_catalog_deleted to purchase_item table.

Revision ID: 20261001173000
Revises: 20260924160000
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "20261001173000"
down_revision: Union[str, Sequence[str], None] = "20260924160000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [col["name"] for col in inspector.get_columns("purchase_item")]

    if "is_catalog_deleted" not in columns:
        op.add_column(
            "purchase_item",
            sa.Column("is_catalog_deleted", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [col["name"] for col in inspector.get_columns("purchase_item")]

    if "is_catalog_deleted" in columns:
        op.drop_column("purchase_item", "is_catalog_deleted")
