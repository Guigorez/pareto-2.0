"""Persist reusable responsibility checklist templates.

Revision ID: 20260831230000
Revises: 20260831220000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260831230000"
down_revision: Union[str, Sequence[str], None] = "20260831220000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())

    if "task_checklist_templates" not in tables:
        op.create_table(
            "task_checklist_templates",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("responsibility_id", sa.Integer(), nullable=False),
            sa.Column("name", sa.String(length=160), nullable=False),
            sa.Column("description", sa.String(length=1000), nullable=True),
            sa.Column("version", sa.Integer(), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("created_by", sa.String(length=64), nullable=True),
            sa.Column("updated_by", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(
                ["responsibility_id"], ["operational_responsibilities.id"]
            ),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint(
                "company_id",
                "responsibility_id",
                name="uq_task_checklist_template_company_responsibility",
            ),
        )

    if "task_checklist_template_items" not in tables:
        op.create_table(
            "task_checklist_template_items",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("template_id", sa.Integer(), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("position", sa.Integer(), nullable=False),
            sa.Column("required", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(
                ["template_id"], ["task_checklist_templates.id"], ondelete="CASCADE"
            ),
            sa.PrimaryKeyConstraint("id"),
        )

    template_indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("task_checklist_templates")}
    for name, columns in (
        ("ix_task_checklist_templates_company_id", ["company_id"]),
        ("ix_task_checklist_templates_responsibility_id", ["responsibility_id"]),
        ("ix_task_checklist_templates_is_active", ["is_active"]),
        ("ix_task_checklist_templates_created_by", ["created_by"]),
        ("ix_task_checklist_templates_updated_by", ["updated_by"]),
    ):
        if name not in template_indexes:
            op.create_index(name, "task_checklist_templates", columns, unique=False)

    item_indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("task_checklist_template_items")}
    for name, columns in (
        ("ix_task_checklist_template_items_template_id", ["template_id"]),
        ("ix_task_checklist_template_items_position", ["position"]),
        ("ix_task_checklist_template_items_required", ["required"]),
    ):
        if name not in item_indexes:
            op.create_index(name, "task_checklist_template_items", columns, unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if "task_checklist_template_items" in tables:
        op.drop_table("task_checklist_template_items")
    if "task_checklist_templates" in tables:
        op.drop_table("task_checklist_templates")
