"""Add the approval workflow projection to tasks.

Revision ID: 20260831150000
Revises: 20260831120000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260831150000"
down_revision: Union[str, Sequence[str], None] = "20260831120000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("tasks")}

    additions = (
        ("approval_state", sa.String(length=32), "not_required"),
        ("approval_requested_by", sa.String(length=64), None),
        ("approval_requested_at", sa.DateTime(), None),
        ("approval_decided_by", sa.String(length=64), None),
        ("approval_decided_at", sa.DateTime(), None),
        ("approval_reason", sa.String(length=1000), None),
    )
    for name, column_type, default in additions:
        if name in columns:
            continue
        kwargs = {"nullable": name != "approval_state"}
        if default is not None:
            kwargs["server_default"] = default
        op.add_column("tasks", sa.Column(name, column_type, **kwargs))

    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("tasks")}
    for name, column in (
        ("ix_tasks_approval_state", "approval_state"),
        ("ix_tasks_approval_requested_by", "approval_requested_by"),
        ("ix_tasks_approval_requested_at", "approval_requested_at"),
        ("ix_tasks_approval_decided_by", "approval_decided_by"),
        ("ix_tasks_approval_decided_at", "approval_decided_at"),
    ):
        if name not in indexes:
            op.create_index(name, "tasks", [column], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("tasks")}
    for name in (
        "ix_tasks_approval_decided_at",
        "ix_tasks_approval_decided_by",
        "ix_tasks_approval_requested_at",
        "ix_tasks_approval_requested_by",
        "ix_tasks_approval_state",
    ):
        indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("tasks")}
        if name in indexes:
            op.drop_index(name, table_name="tasks")

    for name in (
        "approval_reason",
        "approval_decided_at",
        "approval_decided_by",
        "approval_requested_at",
        "approval_requested_by",
        "approval_state",
    ):
        if name in columns:
            op.drop_column("tasks", name)
