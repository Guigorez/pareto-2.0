"""merge_heads

Revision ID: 2273a24979bc
Revises: 20260308160957, a1b2c3d4e5f6
Create Date: 2026-03-18 14:20:24.865765

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '2273a24979bc'
down_revision: Union[str, Sequence[str], None] = ('20260308160957', 'a1b2c3d4e5f6')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
