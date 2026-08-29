"""Add Microsoft Graph Integrations table and CalendarEvent fields.

Revision ID: d3e4f5a6b7c8
Revises: c2d3e4f5a6b7
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d3e4f5a6b7c8"
down_revision: Union[str, Sequence[str], None] = "c2d3e4f5a6b7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. Create microsoft_integrations table if not present
    if "microsoft_integrations" not in existing_tables:
        op.create_table(
            "microsoft_integrations",
            sa.Column("id", sa.Integer(), nullable=False, primary_key=True),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("user_email", sa.String(length=255), nullable=True),
            sa.Column("tenant_id", sa.String(length=100), nullable=False),
            sa.Column("access_token", sa.Text(), nullable=False),
            sa.Column("refresh_token", sa.Text(), nullable=True),
            sa.Column("token_expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("scopes", sa.Text(), nullable=True),
            sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
            sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        )
        op.create_index("ix_microsoft_integrations_company_id", "microsoft_integrations", ["company_id"])

    # 2. Add columns to calendar_events if table exists
    if "calendar_events" in existing_tables:
        existing_cols = {col["name"] for col in inspector.get_columns("calendar_events")}
        if "meet_url" not in existing_cols:
            op.add_column("calendar_events", sa.Column("meet_url", sa.Text(), nullable=True))
        if "platform" not in existing_cols:
            op.add_column("calendar_events", sa.Column("platform", sa.String(length=50), nullable=True))
        if "external_id" not in existing_cols:
            op.add_column("calendar_events", sa.Column("external_id", sa.String(length=255), nullable=True))
            op.create_index("ix_calendar_events_external_id", "calendar_events", ["external_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "microsoft_integrations" in existing_tables:
        op.drop_table("microsoft_integrations")
