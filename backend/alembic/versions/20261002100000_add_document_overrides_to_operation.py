"""add_document_overrides_to_operation

Revision ID: 20261002100000
Revises: 20261001173000
Create Date: 2026-10-02 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '20261002100000'
down_revision: Union[str, Sequence[str], None] = '20261001173000'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("purchase_import_operation")}
    if "document_overrides" not in columns:
        op.add_column(
            "purchase_import_operation",
            sa.Column("document_overrides", sa.JSON().with_variant(postgresql.JSONB(), "postgresql"), nullable=True),
        )


def downgrade() -> None:
    op.drop_column('purchase_import_operation', 'document_overrides')
