"""Add formal approval lifecycle fields to purchase import operations.

Revision ID: 20260902170000
Revises: 20260902160000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260902170000"
down_revision: Union[str, Sequence[str], None] = "20260902160000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    table_name = "purchase_import_operation"
    if table_name in inspector.get_table_names():
        columns = {col["name"] for col in inspector.get_columns(table_name)}
        if "approval_status" not in columns:
            op.add_column(
                table_name,
                sa.Column("approval_status", sa.String(length=32), nullable=False, server_default="draft"),
            )
        if "submitted_by" not in columns:
            op.add_column(
                table_name,
                sa.Column("submitted_by", sa.String(length=64), nullable=True),
            )
            op.create_index("ix_purchase_import_operation_submitted_by", table_name, ["submitted_by"])
        if "submitted_at" not in columns:
            op.add_column(
                table_name,
                sa.Column("submitted_at", sa.DateTime(), nullable=True),
            )
        if "submission_notes" not in columns:
            op.add_column(
                table_name,
                sa.Column("submission_notes", sa.Text(), nullable=True),
            )
        if "reviewed_by" not in columns:
            op.add_column(
                table_name,
                sa.Column("reviewed_by", sa.String(length=64), nullable=True),
            )
            op.create_index("ix_purchase_import_operation_reviewed_by", table_name, ["reviewed_by"])
        if "reviewed_at" not in columns:
            op.add_column(
                table_name,
                sa.Column("reviewed_at", sa.DateTime(), nullable=True),
            )
        if "review_decision" not in columns:
            op.add_column(
                table_name,
                sa.Column("review_decision", sa.String(length=32), nullable=True),
            )
        if "review_notes" not in columns:
            op.add_column(
                table_name,
                sa.Column("review_notes", sa.Text(), nullable=True),
            )
        if "approved_total_fob" not in columns:
            op.add_column(
                table_name,
                sa.Column("approved_total_fob", sa.Float(), nullable=True),
            )
        if "approved_total_cif" not in columns:
            op.add_column(
                table_name,
                sa.Column("approved_total_cif", sa.Float(), nullable=True),
            )
        if "approved_total_landed_cost" not in columns:
            op.add_column(
                table_name,
                sa.Column("approved_total_landed_cost", sa.Float(), nullable=True),
            )
        if "approved_exchange_rate" not in columns:
            op.add_column(
                table_name,
                sa.Column("approved_exchange_rate", sa.Float(), nullable=True),
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    table_name = "purchase_import_operation"
    if table_name in inspector.get_table_names():
        columns = {col["name"] for col in inspector.get_columns(table_name)}
        for col_name in [
            "approved_exchange_rate",
            "approved_total_landed_cost",
            "approved_total_cif",
            "approved_total_fob",
            "review_notes",
            "review_decision",
            "reviewed_at",
            "submission_notes",
            "submitted_at",
            "approval_status",
        ]:
            if col_name in columns:
                op.drop_column(table_name, col_name)
        if "reviewed_by" in columns:
            op.drop_index("ix_purchase_import_operation_reviewed_by", table_name=table_name)
            op.drop_column(table_name, "reviewed_by")
        if "submitted_by" in columns:
            op.drop_index("ix_purchase_import_operation_submitted_by", table_name=table_name)
            op.drop_column(table_name, "submitted_by")
