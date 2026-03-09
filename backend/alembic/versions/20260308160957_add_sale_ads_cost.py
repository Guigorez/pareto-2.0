"""Add real_ads_cost and ads_consolidated_at to Sale

Revision ID: 20260308160957
Revises: 20260308160855
Create Date: 2026-03-08 16:09:57.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = '20260308160957'
down_revision: Union[str, None] = '20260308160855'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('sales', sa.Column('real_ads_cost', sa.Float(), nullable=True))
    op.add_column('sales', sa.Column('ads_consolidated_at', sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column('sales', 'ads_consolidated_at')
    op.drop_column('sales', 'real_ads_cost')
