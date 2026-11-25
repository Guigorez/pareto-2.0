"""Persist idempotency keys for MCP stock and Correios writes.

Revision ID: 20261125150000
Revises: 20261124150000
"""

import sqlalchemy as sa
from alembic import op


revision = "20261125150000"
down_revision = "20261124100000"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not sa.inspect(op.get_bind()).has_table("mcp_write_operations"):
        op.create_table(
            "mcp_write_operations",
            sa.Column("company_id", sa.Integer(), primary_key=True),
            sa.Column("operation", sa.String(40), primary_key=True),
            sa.Column("idempotency_key", sa.String(128), primary_key=True),
            sa.Column("payload_hash", sa.String(64), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("response", sa.JSON()),
        )


def downgrade() -> None:
    op.drop_table("mcp_write_operations")
