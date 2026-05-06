"""add_is_hidden_to_product_profiles

Revision ID: d4e5f6a7b8c9
Revises: c922fdddc246
Create Date: 2026-05-05 12:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, Sequence[str], None] = 'c922fdddc246'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'product_profiles',
        sa.Column('is_hidden', sa.Boolean(), nullable=False, server_default=sa.text('false')),
    )


def downgrade() -> None:
    op.drop_column('product_profiles', 'is_hidden')
