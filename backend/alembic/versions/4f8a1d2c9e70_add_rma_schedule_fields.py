"""Add scheduling fields to RMA tickets.

Revision ID: 4f8a1d2c9e70
Revises: f822242ca40b
Create Date: 2026-08-06
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "4f8a1d2c9e70"
down_revision: Union[str, Sequence[str], None] = "f822242ca40b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("rma_ticket", sa.Column("technician", sa.String(), nullable=True))
    op.add_column("rma_ticket", sa.Column("scheduled_date", sa.DateTime(), nullable=True))
    op.add_column("rma_ticket", sa.Column("due_date", sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column("rma_ticket", "due_date")
    op.drop_column("rma_ticket", "scheduled_date")
    op.drop_column("rma_ticket", "technician")
