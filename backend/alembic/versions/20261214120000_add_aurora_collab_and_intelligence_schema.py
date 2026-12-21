"""Provision the nine Aurora collaboration and intelligence tables.

Revision ID: 20261214120000
Revises: 20261201160000

The DDL mirrors the idempotent statements the Rust backend runs on startup
(``backend-rust/src/domains/aurora_collab/schema.rs`` and
``backend-rust/src/domains/aurora_intelligence.rs``): same tables, columns,
nullability, defaults, foreign keys, unique constraint and indexes.

Reconciliation (P0.2 of ``docs/aurora/AUDITORIA-DESKTOP-2026-12-14.md``):

* ``upgrade()`` is re-executable. A table that already exists (created by the
  Rust ``ensure()`` on a live database) is validated column by column instead
  of being recreated, and missing indexes are added.
* A table with an unexpected layout aborts the upgrade with ``RuntimeError``
  naming the missing columns; nothing is dropped or rewritten during the
  upgrade. See ``backend/alembic/AURORA_RECONCILIATION.md``.
* ``downgrade()`` only removes empty tables. Aurora rows are live
  collaboration data, so a non-empty table aborts the downgrade and asks for an
  explicit export first.
* Alembic autogenerate ignores these tables (``alembic/env.py``), because the
  Rust services own them and they are absent from ``SQLModel.metadata``.

The historical revisions are left untouched: this revision does not run the
destructive ``20261124150000`` drop and does not stamp a database on its own.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261214120000"
down_revision = "20261201160000"
branch_labels = None
depends_on = None

_NOW = sa.text("CURRENT_TIMESTAMP")

#: Rust source of truth used by the offline parity test.
RUST_SOURCES = (
    "backend-rust/src/domains/aurora_collab/schema.rs",
    "backend-rust/src/domains/aurora_intelligence.rs",
)


def _primary_key() -> sa.Column:
    # ``INTEGER`` on SQLite so the disposable test fixture keeps rowid
    # autoincrement; ``BIGSERIAL`` on PostgreSQL, exactly like the Rust DDL.
    return sa.Column(
        "id",
        sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
        primary_key=True,
        autoincrement=True,
    )


def _company_id() -> sa.Column:
    return sa.Column("company_id", sa.Integer(), nullable=False)


def _text(name: str, default: str | None = None) -> sa.Column:
    if default is None:
        return sa.Column(name, sa.Text(), nullable=False)
    return sa.Column(
        name,
        sa.Text(),
        nullable=False,
        server_default=sa.text(f"'{default}'"),
    )


def _optional_text(name: str) -> sa.Column:
    return sa.Column(name, sa.Text(), nullable=True)


def _timestamp(name: str) -> sa.Column:
    return sa.Column(
        name,
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=_NOW,
    )


def _boolean(name: str, default: bool = False) -> sa.Column:
    return sa.Column(
        name,
        sa.Boolean(),
        nullable=False,
        server_default=sa.true() if default else sa.false(),
    )


def _aurora_metadata() -> sa.MetaData:
    """Build the nine tables with the same layout as the Rust statements."""
    metadata = sa.MetaData()

    channels = sa.Table(
        "aurora_channels",
        metadata,
        _primary_key(),
        _company_id(),
        _text("slug"),
        _text("name"),
        _text("sector", default="geral"),
        _text("description", default=""),
        _timestamp("created_at"),
        sa.UniqueConstraint(
            "company_id",
            "slug",
            name="aurora_channels_company_id_slug_key",
        ),
    )

    messages = sa.Table(
        "aurora_messages",
        metadata,
        _primary_key(),
        _company_id(),
        sa.Column(
            "channel_id",
            sa.BigInteger(),
            sa.ForeignKey("aurora_channels.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "parent_id",
            sa.BigInteger(),
            sa.ForeignKey("aurora_messages.id", ondelete="CASCADE"),
            nullable=True,
        ),
        _text("author_id"),
        _text("author_name"),
        _text("body"),
        _text("reactions_json", default="[]"),
        _boolean("pinned"),
        _optional_text("linked_entity_type"),
        _optional_text("linked_entity_id"),
        _timestamp("created_at"),
        _timestamp("updated_at"),
    )

    docs = sa.Table(
        "aurora_docs",
        metadata,
        _primary_key(),
        _company_id(),
        sa.Column(
            "channel_id",
            sa.BigInteger(),
            sa.ForeignKey("aurora_channels.id", ondelete="CASCADE"),
            nullable=False,
        ),
        _text("title"),
        _text("content_md", default=""),
        _text("updated_by", default=""),
        _timestamp("created_at"),
        _timestamp("updated_at"),
    )

    tasks = sa.Table(
        "aurora_tasks",
        metadata,
        _primary_key(),
        _company_id(),
        _text("title"),
        _text("description", default=""),
        _text("status", default="todo"),
        _text("priority", default="medium"),
        _optional_text("assignee_name"),
        sa.Column("due_date", sa.Date(), nullable=True),
        _optional_text("source_type"),
        _optional_text("source_id"),
        sa.Column("my_day_date", sa.Date(), nullable=True),
        _text("created_by"),
        _timestamp("created_at"),
        _timestamp("updated_at"),
    )

    events = sa.Table(
        "aurora_events",
        metadata,
        _primary_key(),
        _company_id(),
        _text("title"),
        _text("description", default=""),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
        _boolean("all_day"),
        _text("category", default="geral"),
        _text("created_by"),
        _timestamp("created_at"),
        _timestamp("updated_at"),
    )

    chart_snapshots = sa.Table(
        "aurora_chart_snapshots",
        metadata,
        _primary_key(),
        _company_id(),
        sa.Column(
            "channel_id",
            sa.BigInteger(),
            sa.ForeignKey("aurora_channels.id", ondelete="SET NULL"),
            nullable=True,
        ),
        _text("title"),
        _text("chart_type", default="line"),
        _text("filters_json", default="{}"),
        _text("frozen_metrics_json", default="{}"),
        _text("decision_note", default=""),
        _text("owner_name", default=""),
        sa.Column("review_date", sa.Date(), nullable=True),
        _timestamp("created_at"),
    )

    decisions = sa.Table(
        "aurora_decisions",
        metadata,
        _primary_key(),
        _company_id(),
        _text("title"),
        _text("root_cause", default=""),
        _text("status", default="aberto"),
        _optional_text("owner_name"),
        _optional_text("snoozed_until_event"),
        _text("symptoms_json", default="[]"),
        _text("next_action", default=""),
        _timestamp("created_at"),
        _timestamp("updated_at"),
    )

    automations = sa.Table(
        "aurora_automations",
        metadata,
        _primary_key(),
        _company_id(),
        _text("name"),
        _text("trigger_expr", default=""),
        _text("condition_expr", default=""),
        _text("exception_expr", default=""),
        _text("action_expr", default=""),
        _text("mode", default="observacao"),
        _boolean("paused"),
        _text("last_replay_json", default="{}"),
        _text("created_by", default=""),
        _timestamp("created_at"),
        _timestamp("updated_at"),
    )

    number_alerts = sa.Table(
        "aurora_saved_number_alerts",
        metadata,
        _primary_key(),
        _company_id(),
        _text("metric_key"),
        _text("title"),
        _text("query_json", default="{}"),
        _text("created_by", default=""),
        _timestamp("created_at"),
    )

    sa.Index("aurora_channels_company_idx", channels.c.company_id, channels.c.id)
    sa.Index(
        "aurora_messages_channel_idx",
        messages.c.company_id,
        messages.c.channel_id,
        sa.text("id DESC"),
    )
    sa.Index(
        "aurora_messages_thread_idx",
        messages.c.company_id,
        messages.c.parent_id,
        messages.c.id,
    )
    sa.Index(
        "aurora_messages_pinned_idx",
        messages.c.company_id,
        messages.c.channel_id,
        postgresql_where=sa.text("pinned"),
        sqlite_where=sa.text("pinned"),
    )
    sa.Index(
        "aurora_docs_channel_idx",
        docs.c.company_id,
        docs.c.channel_id,
        sa.text("updated_at DESC"),
    )
    sa.Index(
        "aurora_tasks_company_status_idx",
        tasks.c.company_id,
        tasks.c.status,
        sa.text("id DESC"),
    )
    sa.Index(
        "aurora_tasks_my_day_idx",
        tasks.c.company_id,
        tasks.c.my_day_date,
        tasks.c.id,
    )
    sa.Index(
        "aurora_tasks_source_idx",
        tasks.c.company_id,
        tasks.c.source_type,
        tasks.c.source_id,
    )
    sa.Index(
        "aurora_events_range_idx",
        events.c.company_id,
        events.c.start_at,
        events.c.end_at,
    )
    sa.Index(
        "aurora_chart_snapshots_company_idx",
        chart_snapshots.c.company_id,
        sa.text("id DESC"),
    )
    sa.Index(
        "aurora_chart_snapshots_channel_idx",
        chart_snapshots.c.company_id,
        chart_snapshots.c.channel_id,
        sa.text("id DESC"),
    )
    sa.Index(
        "aurora_chart_snapshots_review_idx",
        chart_snapshots.c.company_id,
        chart_snapshots.c.review_date,
    )
    sa.Index(
        "aurora_decisions_company_idx",
        decisions.c.company_id,
        decisions.c.status,
        sa.text("id DESC"),
    )
    sa.Index(
        "aurora_automations_company_idx",
        automations.c.company_id,
        sa.text("id DESC"),
    )
    sa.Index(
        "aurora_saved_number_alerts_company_idx",
        number_alerts.c.company_id,
        number_alerts.c.metric_key,
        sa.text("id DESC"),
    )
    sa.Index(
        "aurora_saved_number_alerts_created_idx",
        number_alerts.c.company_id,
        sa.text("created_at DESC"),
    )

    return metadata


def _assert_compatible(bind: sa.engine.Connection, table: sa.Table) -> None:
    """Fail loudly when an existing table cannot serve the Rust handlers."""
    existing = {
        column["name"]: column for column in sa.inspect(bind).get_columns(table.name)
    }
    missing = [column.name for column in table.columns if column.name not in existing]
    if missing:
        raise RuntimeError(
            f"Aurora table {table.name!r} already exists with an incompatible "
            f"layout; missing column(s): {', '.join(missing)}. Reconcile the "
            "table manually before applying revision 20261214120000 "
            "(see backend/alembic/AURORA_RECONCILIATION.md). Nothing was "
            "dropped or rewritten."
        )
    # Primary keys are compared by column name only: SQLite reports the rowid
    # alias (``INTEGER PRIMARY KEY``) as nullable while PostgreSQL reports
    # ``BIGSERIAL PRIMARY KEY`` as not null, and the key is never written by
    # the Rust handlers anyway.
    nullability = sorted(
        column.name
        for column in table.columns
        if column.name in existing
        and not column.primary_key
        and bool(existing[column.name]["nullable"]) != bool(column.nullable)
    )
    if nullability:
        raise RuntimeError(
            f"Aurora table {table.name!r} already exists with incompatible "
            f"nullability for column(s): {', '.join(nullability)}. Reconcile the "
            "table manually before applying revision 20261214120000 "
            "(see backend/alembic/AURORA_RECONCILIATION.md). Nothing was "
            "dropped or rewritten."
        )


def _ensure_indexes(bind: sa.engine.Connection, table: sa.Table) -> None:
    """Create the indexes the table is missing, leaving existing ones alone."""
    existing = {index["name"] for index in sa.inspect(bind).get_indexes(table.name)}
    for index in sorted(table.indexes, key=lambda item: item.name or ""):
        if index.name not in existing:
            index.create(bind)
            existing.add(index.name)


def upgrade() -> None:
    bind = op.get_bind()
    metadata = _aurora_metadata()
    existing_tables = set(sa.inspect(bind).get_table_names())
    for table in metadata.sorted_tables:
        if table.name in existing_tables:
            _assert_compatible(bind, table)
        else:
            table.create(bind)
    for table in metadata.sorted_tables:
        _ensure_indexes(bind, table)


def downgrade() -> None:
    bind = op.get_bind()
    database_tables = set(sa.inspect(bind).get_table_names())
    present = [
        table
        for table in _aurora_metadata().sorted_tables
        if table.name in database_tables
    ]
    non_empty = []
    for table in present:
        row_count = bind.execute(
            sa.select(sa.func.count()).select_from(table)
        ).scalar_one()
        if row_count:
            non_empty.append(f"{table.name} ({row_count} row(s))")
    if non_empty:
        raise RuntimeError(
            "Refusing to drop Aurora tables that contain data: "
            + ", ".join(non_empty)
            + ". Export them first and rerun the downgrade after the data has "
            "been archived (see backend/alembic/AURORA_RECONCILIATION.md)."
        )
    for table in reversed(present):
        table.drop(bind)
