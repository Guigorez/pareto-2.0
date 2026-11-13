"""Add tiktok_product_id to product_profiles and ads_product_groups.

Revision ID: 20261113160000
Revises: 20261113150000
Create Date: 2026-11-13 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "20261113160000"
down_revision: Union[str, Sequence[str], None] = "20261113150000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(bind: sa.engine.Connection, table_name: str, col_name: str) -> bool:
    insp = sa.inspect(bind)
    if not insp.has_table(table_name):
        return False
    return col_name in {col["name"] for col in insp.get_columns(table_name)}


def upgrade() -> None:
    bind = op.get_bind()
    for table_name in ("product_profiles", "ads_product_groups"):
        if sa.inspect(bind).has_table(table_name) and not _has_column(bind, table_name, "tiktok_product_id"):
            op.add_column(table_name, sa.Column("tiktok_product_id", sa.String(255), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    for table_name in ("ads_product_groups", "product_profiles"):
        if _has_column(bind, table_name, "tiktok_product_id"):
            op.drop_column(table_name, "tiktok_product_id")
