"""Add shared daily-plan and focus-mode persistence.

Revision ID: 8d9e0f1a2b3c
Revises: 7c8d9e0f1234
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "8d9e0f1a2b3c"
down_revision: Union[str, Sequence[str], None] = "7c8d9e0f1234"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Older application startups could create these SQLModel tables before
    # Alembic was introduced. Treat a complete legacy schema as already
    # applied so upgrading that database remains safe and repeatable.
    existing_tables = set(sa.inspect(op.get_bind()).get_table_names())
    if {"daily_plans", "daily_plan_items", "focus_sessions", "task_activity"} <= existing_tables:
        return

    op.create_table(
        "daily_plans",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("local_date", sa.Date(), nullable=False),
        sa.Column("timezone", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("company_id", "user_id", "local_date", name="uq_daily_plan_company_user_date"),
    )
    op.create_index("ix_daily_plans_company_id", "daily_plans", ["company_id"], unique=False)
    op.create_index("ix_daily_plans_user_id", "daily_plans", ["user_id"], unique=False)
    op.create_index("ix_daily_plans_local_date", "daily_plans", ["local_date"], unique=False)

    op.create_table(
        "daily_plan_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("daily_plan_id", sa.Integer(), nullable=False),
        sa.Column("task_id", sa.Integer(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("commitment_status", sa.String(length=24), nullable=False),
        sa.Column("source", sa.String(length=24), nullable=False),
        sa.Column("scheduled_start_at", sa.DateTime(), nullable=True),
        sa.Column("scheduled_end_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["daily_plan_id"], ["daily_plans.id"]),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("daily_plan_id", "task_id", name="uq_daily_plan_item_task"),
    )
    op.create_index("ix_daily_plan_items_daily_plan_id", "daily_plan_items", ["daily_plan_id"], unique=False)
    op.create_index("ix_daily_plan_items_task_id", "daily_plan_items", ["task_id"], unique=False)
    op.create_index("ix_daily_plan_items_position", "daily_plan_items", ["position"], unique=False)

    op.create_table(
        "focus_sessions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("task_id", sa.Integer(), nullable=False),
        sa.Column("started_at", sa.DateTime(), nullable=False),
        sa.Column("ended_at", sa.DateTime(), nullable=True),
        sa.Column("end_reason", sa.String(length=24), nullable=True),
        sa.Column("source_client", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_focus_sessions_company_id", "focus_sessions", ["company_id"], unique=False)
    op.create_index("ix_focus_sessions_user_id", "focus_sessions", ["user_id"], unique=False)
    op.create_index("ix_focus_sessions_task_id", "focus_sessions", ["task_id"], unique=False)
    op.create_index("ix_focus_sessions_started_at", "focus_sessions", ["started_at"], unique=False)
    op.create_index("ix_focus_sessions_ended_at", "focus_sessions", ["ended_at"], unique=False)
    op.create_index(
        "uq_focus_sessions_active_user",
        "focus_sessions",
        ["company_id", "user_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
        sqlite_where=sa.text("ended_at IS NULL"),
    )

    op.create_table(
        "task_activity",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("task_id", sa.Integer(), nullable=False),
        sa.Column("actor_id", sa.String(length=64), nullable=False),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("source_client", sa.String(length=24), nullable=False),
        sa.Column("reason", sa.String(length=255), nullable=True),
        sa.Column("from_status", sa.String(length=24), nullable=True),
        sa.Column("to_status", sa.String(length=24), nullable=True),
        sa.Column("payload", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_task_activity_company_id", "task_activity", ["company_id"], unique=False)
    op.create_index("ix_task_activity_task_id", "task_activity", ["task_id"], unique=False)
    op.create_index("ix_task_activity_actor_id", "task_activity", ["actor_id"], unique=False)
    op.create_index("ix_task_activity_event_type", "task_activity", ["event_type"], unique=False)
    op.create_index("ix_task_activity_created_at", "task_activity", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_table("task_activity")
    op.drop_table("focus_sessions")
    op.drop_table("daily_plan_items")
    op.drop_table("daily_plans")
