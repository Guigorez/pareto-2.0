"""Add structured fields used by the realtime operation chat.

Revision ID: 20260903130000
Revises: 20260902170000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260903130000"
down_revision: Union[str, Sequence[str], None] = "20260902170000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    table_name = "purchase_operation_notes"
    if table_name not in inspector.get_table_names():
        return

    columns = {column["name"] for column in inspector.get_columns(table_name)}
    if "category" not in columns:
        op.add_column(
            table_name,
            sa.Column(
                "category",
                sa.String(length=20),
                nullable=False,
                server_default="geral",
            ),
        )

    indexes = {index["name"] for index in inspector.get_indexes(table_name)}
    if "ix_purchase_operation_notes_category" not in indexes:
        op.create_index(
            "ix_purchase_operation_notes_category",
            table_name,
            ["category"],
        )
    if "edited_at" not in columns:
        op.add_column(table_name, sa.Column("edited_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    table_name = "purchase_operation_notes"
    if table_name not in inspector.get_table_names():
        return

    columns = {column["name"] for column in inspector.get_columns(table_name)}
    if "edited_at" in columns:
        op.drop_column(table_name, "edited_at")
    if "category" in columns:
        indexes = {index["name"] for index in inspector.get_indexes(table_name)}
        if "ix_purchase_operation_notes_category" in indexes:
            op.drop_index("ix_purchase_operation_notes_category", table_name=table_name)
        op.drop_column(table_name, "category")
