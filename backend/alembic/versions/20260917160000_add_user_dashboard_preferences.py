"""Add user_dashboard_preferences table for Home cockpit.

Revision ID: 20260917160000
Revises: 20260917150000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260917160000"
down_revision: Union[str, Sequence[str], None] = "20260917150000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "user_dashboard_preferences" in existing_tables:
        return

    op.create_table(
        "user_dashboard_preferences",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("dashboard_key", sa.String(length=64), server_default="home", nullable=False),
        sa.Column("layout", sa.Text(), server_default="{}", nullable=False),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "company_id", "dashboard_key", name="uq_user_company_dashboard"),
    )
    op.create_index(
        "ix_user_dashboard_preferences_user_id",
        "user_dashboard_preferences",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_user_dashboard_preferences_company_id",
        "user_dashboard_preferences",
        ["company_id"],
        unique=False,
    )
    op.create_index(
        "ix_user_dashboard_preferences_dashboard_key",
        "user_dashboard_preferences",
        ["dashboard_key"],
        unique=False,
    )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "user_dashboard_preferences" in existing_tables:
        op.drop_index("ix_user_dashboard_preferences_dashboard_key", table_name="user_dashboard_preferences")
        op.drop_index("ix_user_dashboard_preferences_company_id", table_name="user_dashboard_preferences")
        op.drop_index("ix_user_dashboard_preferences_user_id", table_name="user_dashboard_preferences")
        op.drop_table("user_dashboard_preferences")
