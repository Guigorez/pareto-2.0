"""Add waiting third party and evidence fields to tasks.

Revision ID: 20260902160000
Revises: 20260902150000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260902160000"
down_revision: Union[str, Sequence[str], None] = "20260902150000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    task_columns = {col["name"] for col in inspector.get_columns("tasks")}

    if "requires_evidence" not in task_columns:
        op.add_column(
            "tasks",
            sa.Column("requires_evidence", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        )
    if "waiting_third_party_since" not in task_columns:
        op.add_column(
            "tasks",
            sa.Column("waiting_third_party_since", sa.DateTime(), nullable=True),
        )
        op.create_index(
            "ix_tasks_waiting_third_party_since",
            "tasks",
            ["waiting_third_party_since"],
        )
    if "waiting_third_party_entity" not in task_columns:
        op.add_column(
            "tasks",
            sa.Column("waiting_third_party_entity", sa.String(length=120), nullable=True),
        )
    if "evidence_text" not in task_columns:
        op.add_column(
            "tasks",
            sa.Column("evidence_text", sa.Text(), nullable=True),
        )
    if "evidence_url" not in task_columns:
        op.add_column(
            "tasks",
            sa.Column("evidence_url", sa.String(length=500), nullable=True),
        )
    if "evidence_protocol" not in task_columns:
        op.add_column(
            "tasks",
            sa.Column("evidence_protocol", sa.String(length=100), nullable=True),
        )
    if "evidence_registered_by" not in task_columns:
        op.add_column(
            "tasks",
            sa.Column("evidence_registered_by", sa.String(length=64), nullable=True),
        )
        op.create_index(
            "ix_tasks_evidence_registered_by",
            "tasks",
            ["evidence_registered_by"],
        )
    if "evidence_registered_at" not in task_columns:
        op.add_column(
            "tasks",
            sa.Column("evidence_registered_at", sa.DateTime(), nullable=True),
        )
        op.create_index(
            "ix_tasks_evidence_registered_at",
            "tasks",
            ["evidence_registered_at"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    task_columns = {col["name"] for col in inspector.get_columns("tasks")}

    if "evidence_registered_at" in task_columns:
        op.drop_index("ix_tasks_evidence_registered_at", table_name="tasks")
        op.drop_column("tasks", "evidence_registered_at")
    if "evidence_registered_by" in task_columns:
        op.drop_index("ix_tasks_evidence_registered_by", table_name="tasks")
        op.drop_column("tasks", "evidence_registered_by")
    if "evidence_protocol" in task_columns:
        op.drop_column("tasks", "evidence_protocol")
    if "evidence_url" in task_columns:
        op.drop_column("tasks", "evidence_url")
    if "evidence_text" in task_columns:
        op.drop_column("tasks", "evidence_text")
    if "waiting_third_party_entity" in task_columns:
        op.drop_column("tasks", "waiting_third_party_entity")
    if "waiting_third_party_since" in task_columns:
        op.drop_index("ix_tasks_waiting_third_party_since", table_name="tasks")
        op.drop_column("tasks", "waiting_third_party_since")
    if "requires_evidence" in task_columns:
        op.drop_column("tasks", "requires_evidence")
