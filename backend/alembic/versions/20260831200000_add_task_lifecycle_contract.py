"""Add task lifecycle versioning, recoverable archive and blocker metadata.

Revision ID: 20260831200000
Revises: 20260831180000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260831200000"
down_revision: Union[str, Sequence[str], None] = "20260831180000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("tasks")}

    additions = (
        ("version", sa.Integer(), 1),
        ("archived_at", sa.DateTime(), None),
        ("archived_by", sa.String(length=64), None),
        ("archive_reason", sa.String(length=1000), None),
        ("blocked_from_status", sa.String(length=24), None),
        ("blocked_at", sa.DateTime(), None),
        ("blocked_by", sa.String(length=64), None),
        ("blocked_reason", sa.String(length=1000), None),
    )
    for name, column_type, default in additions:
        if name in columns:
            continue
        kwargs = {"nullable": name == "version"}
        if name == "version":
            kwargs["server_default"] = sa.text("1")
        op.add_column("tasks", sa.Column(name, column_type, **kwargs))

    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("tasks")}
    for name, column in (
        ("ix_tasks_archived_at", "archived_at"),
        ("ix_tasks_archived_by", "archived_by"),
        ("ix_tasks_blocked_at", "blocked_at"),
        ("ix_tasks_blocked_by", "blocked_by"),
    ):
        if name not in indexes:
            op.create_index(name, "tasks", [column], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("tasks")}
    for name in (
        "ix_tasks_blocked_by",
        "ix_tasks_blocked_at",
        "ix_tasks_archived_by",
        "ix_tasks_archived_at",
    ):
        if name in indexes:
            op.drop_index(name, table_name="tasks")

    columns = {column["name"] for column in sa.inspect(bind).get_columns("tasks")}
    for name in (
        "blocked_reason",
        "blocked_by",
        "blocked_at",
        "blocked_from_status",
        "archive_reason",
        "archived_by",
        "archived_at",
        "version",
    ):
        if name in columns:
            op.drop_column("tasks", name)
