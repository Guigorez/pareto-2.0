"""Add financial_posting_comments table.

Revision ID: 20260924160000
Revises: 20260917160000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260924160000"
down_revision: Union[str, Sequence[str], None] = "20260917160000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "financial_posting_comments" in existing_tables:
        return

    op.create_table(
        "financial_posting_comments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("posting_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=128), nullable=False),
        sa.Column("user_name", sa.String(length=150), nullable=False),
        sa.Column("user_avatar", sa.String(length=512), nullable=True),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["posting_id"], ["financial_postings.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_financial_posting_comments_company_id",
        "financial_posting_comments",
        ["company_id"],
    )
    op.create_index(
        "ix_financial_posting_comments_posting_id",
        "financial_posting_comments",
        ["posting_id"],
    )
    op.create_index(
        "ix_financial_posting_comments_user_id",
        "financial_posting_comments",
        ["user_id"],
    )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "financial_posting_comments" in existing_tables:
        op.drop_table("financial_posting_comments")
