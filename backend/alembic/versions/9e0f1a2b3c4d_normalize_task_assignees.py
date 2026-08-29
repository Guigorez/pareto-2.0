"""Normalize task assignees while preserving the legacy JSON projection.

Revision ID: 9e0f1a2b3c4d
Revises: 8d9e0f1a2b3c
"""

import json
from datetime import datetime
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "9e0f1a2b3c4d"
down_revision: Union[str, Sequence[str], None] = "8d9e0f1a2b3c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "task_assignees" not in tables:
        op.create_table(
            "task_assignees",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("task_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.String(length=64), nullable=False),
            sa.Column("role", sa.String(length=24), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("task_id", "user_id", name="uq_task_assignee_user"),
        )

    indexes = {index.get("name") for index in sa.inspect(bind).get_indexes("task_assignees")}
    if "ix_task_assignees_task_id" not in indexes:
        op.create_index("ix_task_assignees_task_id", "task_assignees", ["task_id"], unique=False)
    if "ix_task_assignees_user_id" not in indexes:
        op.create_index("ix_task_assignees_user_id", "task_assignees", ["user_id"], unique=False)

    # Backfill safely in Python so malformed legacy JSON is ignored rather
    # than aborting the entire migration. New writes keep both projections in
    # sync until the legacy column can be retired in a later migration.
    rows = bind.execute(sa.text("SELECT id, assignees FROM tasks")).fetchall()
    insert = sa.text(
        """
        INSERT INTO task_assignees (task_id, user_id, role, created_at, updated_at)
        VALUES (:task_id, :user_id, :role, :created_at, :updated_at)
        """
    )
    now = datetime.utcnow()
    for row in rows:
        raw = row[1]
        if not raw:
            continue
        try:
            assignees = json.loads(raw) if isinstance(raw, str) else raw
        except (json.JSONDecodeError, TypeError):
            continue
        if not isinstance(assignees, list):
            continue
        seen = set()
        for index, assignee in enumerate(assignees):
            if not isinstance(assignee, dict) or not assignee.get("id"):
                continue
            user_id = str(assignee["id"])
            if user_id in seen:
                continue
            seen.add(user_id)
            already_present = bind.execute(
                sa.text(
                    "SELECT 1 FROM task_assignees "
                    "WHERE task_id = :task_id AND user_id = :user_id"
                ),
                {"task_id": row[0], "user_id": user_id},
            ).scalar_one_or_none()
            if already_present:
                continue
            bind.execute(
                insert,
                {
                    "task_id": row[0],
                    "user_id": user_id,
                    "role": "primary" if index == 0 else "collaborator",
                    "created_at": now,
                    "updated_at": now,
                },
            )


def downgrade() -> None:
    op.drop_table("task_assignees")
