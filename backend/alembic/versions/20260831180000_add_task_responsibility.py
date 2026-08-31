"""Add the optional operational responsibility reference to tasks.

Revision ID: 20260831180000
Revises: 20260831150000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260831180000"
down_revision: Union[str, Sequence[str], None] = "20260831150000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("tasks")}
    if "responsibility_id" not in columns:
        op.add_column(
            "tasks",
            sa.Column(
                "responsibility_id",
                sa.Integer(),
                sa.ForeignKey("operational_responsibilities.id"),
                nullable=True,
            ),
        )

    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("tasks")}
    if "ix_tasks_responsibility_id" not in indexes:
        op.create_index("ix_tasks_responsibility_id", "tasks", ["responsibility_id"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("tasks")}
    if "ix_tasks_responsibility_id" in indexes:
        op.drop_index("ix_tasks_responsibility_id", table_name="tasks")

    columns = {column["name"] for column in sa.inspect(bind).get_columns("tasks")}
    if "responsibility_id" in columns:
        op.drop_column("tasks", "responsibility_id")
