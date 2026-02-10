"""add task access and lock fields

Revision ID: 8e3b1d9f2a5c
Revises: 57dfe7961b23
Create Date: 2026-02-10 00:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "8e3b1d9f2a5c"
down_revision: Union[str, Sequence[str], None] = "57dfe7961b23"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("visibility_scope", sa.String(length=32), nullable=False, server_default="general"))
    op.add_column("tasks", sa.Column("owner_id", sa.String(length=64), nullable=True))
    op.add_column("tasks", sa.Column("team_id", sa.String(length=64), nullable=True))
    op.add_column("tasks", sa.Column("edit_lock_user_id", sa.String(length=64), nullable=True))
    op.add_column("tasks", sa.Column("edit_lock_at", sa.DateTime(), nullable=True))

    op.create_index(op.f("ix_tasks_visibility_scope"), "tasks", ["visibility_scope"], unique=False)
    op.create_index(op.f("ix_tasks_owner_id"), "tasks", ["owner_id"], unique=False)
    op.create_index(op.f("ix_tasks_team_id"), "tasks", ["team_id"], unique=False)
    op.create_index(op.f("ix_tasks_edit_lock_user_id"), "tasks", ["edit_lock_user_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_tasks_edit_lock_user_id"), table_name="tasks")
    op.drop_index(op.f("ix_tasks_team_id"), table_name="tasks")
    op.drop_index(op.f("ix_tasks_owner_id"), table_name="tasks")
    op.drop_index(op.f("ix_tasks_visibility_scope"), table_name="tasks")

    op.drop_column("tasks", "edit_lock_at")
    op.drop_column("tasks", "edit_lock_user_id")
    op.drop_column("tasks", "team_id")
    op.drop_column("tasks", "owner_id")
    op.drop_column("tasks", "visibility_scope")
