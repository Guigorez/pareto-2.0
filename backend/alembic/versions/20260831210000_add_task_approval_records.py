"""Add versioned task approval requests and decisions.

Revision ID: 20260831210000
Revises: 20260831200000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260831210000"
down_revision: Union[str, Sequence[str], None] = "20260831200000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())

    if "task_approval_requests" not in tables:
        op.create_table(
            "task_approval_requests",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("task_id", sa.Integer(), nullable=False),
            sa.Column("submitted_task_version", sa.Integer(), nullable=False),
            sa.Column("state", sa.String(length=32), nullable=False),
            sa.Column("requested_by", sa.String(length=64), nullable=True),
            sa.Column("requested_at", sa.DateTime(), nullable=False),
            sa.Column("snapshot", sa.Text(), nullable=False),
            sa.Column("superseded_at", sa.DateTime(), nullable=True),
            sa.Column("closed_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
    if "task_approval_decisions" not in tables:
        op.create_table(
            "task_approval_decisions",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("task_id", sa.Integer(), nullable=False),
            sa.Column("request_id", sa.Integer(), nullable=False),
            sa.Column("decision", sa.String(length=32), nullable=False),
            sa.Column("decided_by", sa.String(length=64), nullable=True),
            sa.Column("reason", sa.Text(), nullable=True),
            sa.Column("evaluated_task_version", sa.Integer(), nullable=False),
            sa.Column("snapshot", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["request_id"], ["task_approval_requests.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )

    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("task_approval_requests")}
    for name, columns in (
        ("ix_task_approval_requests_company_id", ["company_id"]),
        ("ix_task_approval_requests_task_id", ["task_id"]),
        ("ix_task_approval_requests_state", ["state"]),
        ("ix_task_approval_requests_requested_by", ["requested_by"]),
        ("ix_task_approval_requests_requested_at", ["requested_at"]),
        ("ix_task_approval_requests_closed_at", ["closed_at"]),
        ("ix_task_approval_requests_task_state", ["task_id", "state"]),
        ("ix_task_approval_requests_company_state", ["company_id", "state"]),
    ):
        if name not in indexes:
            op.create_index(name, "task_approval_requests", columns, unique=False)

    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("task_approval_decisions")}
    for name, column in (
        ("ix_task_approval_decisions_company_id", "company_id"),
        ("ix_task_approval_decisions_task_id", "task_id"),
        ("ix_task_approval_decisions_request_id", "request_id"),
        ("ix_task_approval_decisions_decision", "decision"),
        ("ix_task_approval_decisions_decided_by", "decided_by"),
        ("ix_task_approval_decisions_created_at", "created_at"),
    ):
        if name not in indexes:
            op.create_index(name, "task_approval_decisions", [column], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    for table in ("task_approval_decisions", "task_approval_requests"):
        if table in sa.inspect(bind).get_table_names():
            op.drop_table(table)

