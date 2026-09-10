"""Create sync_runs and sync_locks tables for reliable ERP synchronization.

Revision ID: 20260908000000
Revises: 20260906200000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260908000000"
down_revision: Union[str, Sequence[str], None] = "20260906200000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "sync_runs" not in existing_tables:
        op.create_table(
            "sync_runs",
            sa.Column("id", sa.Integer(), nullable=False, primary_key=True, autoincrement=True),
            sa.Column("company_id", sa.Integer(), nullable=True),
            sa.Column("sync_type", sa.String(length=64), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="running"),
            sa.Column("started_at", sa.DateTime(), nullable=False),
            sa.Column("finished_at", sa.DateTime(), nullable=True),
            sa.Column("duration_seconds", sa.Float(), nullable=True),
            sa.Column("records_synced", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("records_updated", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("records_failed", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("error_detail", sa.Text(), nullable=True),
            sa.Column("triggered_by", sa.String(length=64), nullable=False, server_default="cron"),
            sa.Column("run_metadata", sa.Text(), nullable=True),
        )
        op.create_index("ix_sync_runs_started_at", "sync_runs", ["started_at"])
        op.create_index("ix_sync_runs_company_type", "sync_runs", ["company_id", "sync_type"])
        op.create_index("ix_sync_runs_status", "sync_runs", ["status"])

    if "sync_locks" not in existing_tables:
        op.create_table(
            "sync_locks",
            sa.Column("lock_key", sa.String(length=128), nullable=False, primary_key=True),
            sa.Column("owner", sa.String(length=128), nullable=False, server_default=""),
            sa.Column("acquired_at", sa.DateTime(), nullable=False),
            sa.Column("expires_at", sa.DateTime(), nullable=False),
        )
        op.create_index("ix_sync_locks_expires_at", "sync_locks", ["expires_at"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "sync_locks" in existing_tables:
        op.drop_table("sync_locks")

    if "sync_runs" in existing_tables:
        op.drop_table("sync_runs")
