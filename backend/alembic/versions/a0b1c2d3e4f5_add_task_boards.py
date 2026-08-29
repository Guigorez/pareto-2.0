"""Add named task boards and associate tasks with a board."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a0b1c2d3e4f5"
down_revision: Union[str, Sequence[str], None] = "9e0f1a2b3c4d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "task_boards" not in tables:
        op.create_table(
            "task_boards",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("description", sa.String(length=500), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_task_boards_company_id", "task_boards", ["company_id"], unique=False)

    if "tasks" not in tables:
        return

    task_columns = {column["name"] for column in sa.inspect(bind).get_columns("tasks")}
    if "board_id" not in task_columns:
        op.add_column(
            "tasks",
            sa.Column("board_id", sa.Integer(), nullable=True),
        )

    indexes = {index.get("name") for index in sa.inspect(bind).get_indexes("tasks")}
    if "ix_tasks_board_id" not in indexes:
        op.create_index("ix_tasks_board_id", "tasks", ["board_id"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "tasks" in tables:
        indexes = {index.get("name") for index in sa.inspect(bind).get_indexes("tasks")}
        if "ix_tasks_board_id" in indexes:
            op.drop_index("ix_tasks_board_id", table_name="tasks")
        columns = {column["name"] for column in sa.inspect(bind).get_columns("tasks")}
        if "board_id" in columns:
            with op.batch_alter_table("tasks") as batch_op:
                batch_op.drop_column("board_id")

    if "task_boards" in tables:
        op.drop_table("task_boards")
