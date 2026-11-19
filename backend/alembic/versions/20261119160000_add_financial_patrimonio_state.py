"""Add shared per-company financial_patrimonio_states table.

Revision ID: 20261119160000
Revises: 20261116120000
"""

from alembic import op
import sqlalchemy as sa


revision = "20261119160000"
down_revision = "20261116120000"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("financial_patrimonio_states"):
        op.create_table(
            "financial_patrimonio_states",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("company_id", sa.Integer(), nullable=False, index=True),
            sa.Column("scope", sa.String(length=32), nullable=False, server_default="propria"),
            sa.Column("metric_overrides_json", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("animoshop_portfolio_json", sa.Text(), nullable=True),
            sa.Column("bank_accounts_json", sa.Text(), nullable=True),
            sa.Column("history_json", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("updated_by_id", sa.String(length=64), nullable=True),
            sa.Column("updated_by_name", sa.String(length=120), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("company_id", name="uq_financial_patrimonio_company"),
        )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("financial_patrimonio_states"):
        op.drop_table("financial_patrimonio_states")
