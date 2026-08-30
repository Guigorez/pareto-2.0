"""Create the durable, entity-independent audit event table.

Revision ID: 20260829210000
Revises: 20260829120000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260829210000"
down_revision: Union[str, Sequence[str], None] = "20260829120000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if "audit_events" in set(sa.inspect(bind).get_table_names()):
        return

    op.create_table(
        "audit_events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("actor_type", sa.String(length=24), nullable=False),
        sa.Column("actor_id", sa.String(length=128), nullable=True),
        sa.Column("actor_name_snapshot", sa.String(length=160), nullable=True),
        sa.Column("action", sa.String(length=100), nullable=False),
        sa.Column("entity_type", sa.String(length=64), nullable=False),
        sa.Column("entity_id", sa.String(length=128), nullable=True),
        sa.Column("entity_label_snapshot", sa.String(length=255), nullable=True),
        sa.Column("outcome", sa.String(length=16), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("changes_json", sa.Text(), nullable=True),
        sa.Column("metadata_json", sa.Text(), nullable=True),
        sa.Column("source_client", sa.String(length=32), nullable=False),
        sa.Column("request_id", sa.String(length=128), nullable=True),
        sa.Column("deployment_sha", sa.String(length=64), nullable=True),
        sa.Column("agent_run_id", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_audit_events_occurred_at", "audit_events", ["occurred_at"])
    op.create_index("ix_audit_events_company_id", "audit_events", ["company_id"])
    op.create_index("ix_audit_events_actor_type", "audit_events", ["actor_type"])
    op.create_index("ix_audit_events_actor_id", "audit_events", ["actor_id"])
    op.create_index("ix_audit_events_action", "audit_events", ["action"])
    op.create_index("ix_audit_events_entity_type", "audit_events", ["entity_type"])
    op.create_index("ix_audit_events_entity_id", "audit_events", ["entity_id"])
    op.create_index("ix_audit_events_outcome", "audit_events", ["outcome"])
    op.create_index("ix_audit_events_source_client", "audit_events", ["source_client"])
    op.create_index("ix_audit_events_request_id", "audit_events", ["request_id"])
    op.create_index("ix_audit_events_agent_run_id", "audit_events", ["agent_run_id"])
    op.create_index("ix_audit_events_created_at", "audit_events", ["created_at"])
    op.create_index(
        "ix_audit_events_company_occurred",
        "audit_events",
        ["company_id", "occurred_at"],
    )
    op.create_index(
        "ix_audit_events_actor_occurred",
        "audit_events",
        ["actor_id", "occurred_at"],
    )
    op.create_index(
        "ix_audit_events_entity",
        "audit_events",
        ["entity_type", "entity_id"],
    )


def downgrade() -> None:
    if "audit_events" not in set(sa.inspect(op.get_bind()).get_table_names()):
        return
    for name in (
        "ix_audit_events_entity",
        "ix_audit_events_actor_occurred",
        "ix_audit_events_company_occurred",
        "ix_audit_events_agent_run_id",
        "ix_audit_events_request_id",
        "ix_audit_events_source_client",
        "ix_audit_events_outcome",
        "ix_audit_events_created_at",
        "ix_audit_events_entity_id",
        "ix_audit_events_entity_type",
        "ix_audit_events_action",
        "ix_audit_events_actor_id",
        "ix_audit_events_actor_type",
        "ix_audit_events_company_id",
        "ix_audit_events_occurred_at",
    ):
        op.drop_index(name, table_name="audit_events")
    op.drop_table("audit_events")
