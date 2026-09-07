"""Add task_resource_links table for operational resource attachments.

Revision ID: 20260906180000
Revises: 20260903150000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260906180000"
down_revision: Union[str, Sequence[str], None] = "20260903150000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())

    if "task_resource_links" not in tables:
        op.create_table(
            "task_resource_links",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("task_id", sa.Integer(), nullable=False),
            sa.Column("resource_type", sa.String(length=64), nullable=False),
            sa.Column("resource_id", sa.String(length=128), nullable=True),
            sa.Column("parameters", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("purpose", sa.String(length=64), nullable=False, server_default="verification"),
            sa.Column("created_by", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )

    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("task_resource_links")}
    for name, columns in (
        ("ix_task_resource_links_company_id", ["company_id"]),
        ("ix_task_resource_links_task_id", ["task_id"]),
        ("ix_task_resource_links_resource_type", ["resource_type"]),
        ("ix_task_resource_links_resource_id", ["resource_id"]),
        ("ix_task_resource_links_created_by", ["created_by"]),
        ("ix_task_resource_links_task", ["company_id", "task_id"]),
    ):
        if name not in indexes:
            op.create_index(name, "task_resource_links", columns, unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if "task_resource_links" in tables:
        op.drop_table("task_resource_links")
