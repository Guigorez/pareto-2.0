"""Merge multiple heads

Revision ID: 76d3d7a97563
Revises: 20260407183000, d4e5f6a7b8c9
Create Date: 2026-06-16 12:31:39.002589

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '76d3d7a97563'
down_revision: Union[str, Sequence[str], None] = ('20260407183000', 'd4e5f6a7b8c9')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
