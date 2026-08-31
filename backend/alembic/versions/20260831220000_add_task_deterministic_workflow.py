"""Persist task checklists and prerequisite relationships.

Revision ID: 20260831220000
Revises: 20260831210000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260831220000"
down_revision: Union[str, Sequence[str], None] = "20260831210000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "task_checklist_items" not in tables:
        op.create_table(
            "task_checklist_items",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("task_id", sa.Integer(), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("position", sa.Integer(), nullable=False),
            sa.Column("required", sa.Boolean(), nullable=False),
            sa.Column("completed", sa.Boolean(), nullable=False),
            sa.Column("completed_by", sa.String(length=64), nullable=True),
            sa.Column("completed_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
    if "task_dependencies" not in tables:
        op.create_table(
            "task_dependencies",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("task_id", sa.Integer(), nullable=False),
            sa.Column("depends_on_task_id", sa.Integer(), nullable=False),
            sa.Column("dependency_type", sa.String(length=24), nullable=False),
            sa.Column("created_by", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["depends_on_task_id"], ["tasks.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("task_id", "depends_on_task_id", name="uq_task_dependency_pair"),
        )

    checklist_indexes = {item.get("name") for item in inspector.get_indexes("task_checklist_items")}
    for name, columns in (
        ("ix_task_checklist_items_company_id", ["company_id"]),
        ("ix_task_checklist_items_task_id", ["task_id"]),
        ("ix_task_checklist_items_position", ["position"]),
        ("ix_task_checklist_items_required", ["required"]),
        ("ix_task_checklist_items_completed", ["completed"]),
        ("ix_task_checklist_items_completed_by", ["completed_by"]),
        ("ix_task_checklist_items_completed_at", ["completed_at"]),
    ):
        if name not in checklist_indexes:
            op.create_index(name, "task_checklist_items", columns, unique=False)

    dependency_indexes = {item.get("name") for item in inspector.get_indexes("task_dependencies")}
    for name, columns in (
        ("ix_task_dependencies_company_id", ["company_id"]),
        ("ix_task_dependencies_task_id", ["task_id"]),
        ("ix_task_dependencies_depends_on_task_id", ["depends_on_task_id"]),
        ("ix_task_dependencies_dependency_type", ["dependency_type"]),
        ("ix_task_dependencies_created_by", ["created_by"]),
        ("ix_task_dependencies_created_at", ["created_at"]),
    ):
        if name not in dependency_indexes:
            op.create_index(name, "task_dependencies", columns, unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if "task_dependencies" in tables:
        op.drop_table("task_dependencies")
    if "task_checklist_items" in tables:
        op.drop_table("task_checklist_items")
