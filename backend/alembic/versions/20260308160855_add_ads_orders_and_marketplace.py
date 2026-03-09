"""Add orders_with_ads, total_orders, marketplace to AdSpend

Revision ID: 20260308160855
Revises: b3c4d5e6f7a8
Create Date: 2026-03-08 16:08:55.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = '20260308160855'
down_revision: Union[str, None] = 'b3c4d5e6f7a8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('ad_spend', sa.Column('orders_with_ads', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('ad_spend', sa.Column('total_orders', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('ad_spend', sa.Column('marketplace', sa.String(length=50), nullable=True, index=True))
    op.add_column('ad_spend', sa.Column('ads_consolidated_at', sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column('ad_spend', 'ads_consolidated_at')
    op.drop_column('ad_spend', 'marketplace')
    op.drop_column('ad_spend', 'total_orders')
    op.drop_column('ad_spend', 'orders_with_ads')
