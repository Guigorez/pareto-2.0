"""Add DRE period closing and approval table.

Revision ID: 20260902150000
Revises: 20260831230000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260902150000"
down_revision: Union[str, Sequence[str], None] = "20260831230000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())

    if "dre_period_closings" not in tables:
        op.create_table(
            "dre_period_closings",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("year", sa.Integer(), nullable=False),
            sa.Column("month", sa.Integer(), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="draft"),
            sa.Column("submitted_by", sa.String(length=64), nullable=True),
            sa.Column("submitted_by_name", sa.String(length=120), nullable=True),
            sa.Column("submitted_at", sa.DateTime(), nullable=True),
            sa.Column("reviewed_by", sa.String(length=64), nullable=True),
            sa.Column("reviewed_by_name", sa.String(length=120), nullable=True),
            sa.Column("reviewed_at", sa.DateTime(), nullable=True),
            sa.Column("review_decision", sa.String(length=32), nullable=True),
            sa.Column("review_notes", sa.Text(), nullable=True),
            sa.Column("presented_by", sa.String(length=64), nullable=True),
            sa.Column("presented_by_name", sa.String(length=120), nullable=True),
            sa.Column("presented_at", sa.DateTime(), nullable=True),
            sa.Column("net_revenue_snapshot", sa.Numeric(precision=14, scale=2), nullable=True),
            sa.Column("net_profit_snapshot", sa.Numeric(precision=14, scale=2), nullable=True),
            sa.Column("margin_snapshot", sa.Numeric(precision=6, scale=2), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint(
                "company_id", "year", "month", name="uq_dre_period_closing_company_year_month"
            ),
        )
        op.create_index(
            "ix_dre_period_closings_company_id",
            "dre_period_closings",
            ["company_id"],
        )
        op.create_index(
            "ix_dre_period_closings_year",
            "dre_period_closings",
            ["year"],
        )
        op.create_index(
            "ix_dre_period_closings_month",
            "dre_period_closings",
            ["month"],
        )
        op.create_index(
            "ix_dre_period_closings_status",
            "dre_period_closings",
            ["status"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())

    if "dre_period_closings" in tables:
        op.drop_table("dre_period_closings")
