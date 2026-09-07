"""Add client_id and composite index to operation notes, and user_id to notifications.

Revision ID: 20260906190000
Revises: 20260906180000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260906190000"
down_revision: Union[str, Sequence[str], None] = "20260906180000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. Update purchase_operation_notes
    notes_table = "purchase_operation_notes"
    if notes_table in existing_tables:
        columns = {c["name"] for c in inspector.get_columns(notes_table)}
        indexes = {i["name"] for i in inspector.get_indexes(notes_table)}

        if "client_id" not in columns:
            op.add_column(
                notes_table,
                sa.Column("client_id", sa.String(length=100), nullable=True),
            )
        if "ix_purchase_operation_notes_client_id" not in indexes:
            op.create_index(
                "ix_purchase_operation_notes_client_id",
                notes_table,
                ["client_id"],
            )
        if "ix_purchase_operation_notes_op_id_id" not in indexes:
            op.create_index(
                "ix_purchase_operation_notes_op_id_id",
                notes_table,
                ["operation_id", "id"],
            )

    # 2. Update notifications
    notif_table = "notifications"
    if notif_table in existing_tables:
        columns = {c["name"] for c in inspector.get_columns(notif_table)}
        indexes = {i["name"] for i in inspector.get_indexes(notif_table)}

        if "user_id" not in columns:
            op.add_column(
                notif_table,
                sa.Column("user_id", sa.String(length=100), nullable=True),
            )
        if "ix_notifications_user_id" not in indexes:
            op.create_index(
                "ix_notifications_user_id",
                notif_table,
                ["user_id"],
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    notif_table = "notifications"
    if notif_table in existing_tables:
        indexes = {i["name"] for i in inspector.get_indexes(notif_table)}
        if "ix_notifications_user_id" in indexes:
            op.drop_index("ix_notifications_user_id", table_name=notif_table)
        columns = {c["name"] for c in inspector.get_columns(notif_table)}
        if "user_id" in columns:
            op.drop_column(notif_table, "user_id")

    notes_table = "purchase_operation_notes"
    if notes_table in existing_tables:
        indexes = {i["name"] for i in inspector.get_indexes(notes_table)}
        if "ix_purchase_operation_notes_op_id_id" in indexes:
            op.drop_index("ix_purchase_operation_notes_op_id_id", table_name=notes_table)
        if "ix_purchase_operation_notes_client_id" in indexes:
            op.drop_index("ix_purchase_operation_notes_client_id", table_name=notes_table)
        columns = {c["name"] for c in inspector.get_columns(notes_table)}
        if "client_id" in columns:
            op.drop_column(notes_table, "client_id")
