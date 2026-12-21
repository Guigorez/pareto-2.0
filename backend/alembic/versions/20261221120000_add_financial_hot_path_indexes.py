"""Add composite indexes for financial and goal hot paths.

Revision ID: 20261221120000
Revises: 20261214120000

The finance queries always scope by company and then filter by due date,
competence date, payment date, status or recurrence. DRE aggregation also
groups by the effective date (`COALESCE(competence_date, due_date)`) and
subcategory, while active task lookups filter on company, status and due date
excluding archived rows. Expression and partial indexes are PostgreSQL-only;
SQLite still gets the plain composite indexes and skips the PG-only ones.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261221120000"
down_revision = "20261214120000"
branch_labels = None
depends_on = None


COMPOSITE_INDEXES: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    (
        "financial_postings",
        "ix_fin_postings_company_due_id",
        ("company_id", "due_date", "id"),
    ),
    (
        "financial_postings",
        "ix_fin_postings_company_competence_id",
        ("company_id", "competence_date", "id"),
    ),
    (
        "financial_postings",
        "ix_fin_postings_company_payment_id",
        ("company_id", "payment_date", "id"),
    ),
    (
        "financial_postings",
        "ix_fin_postings_company_status_due_id",
        ("company_id", "status", "due_date", "id"),
    ),
    (
        "financial_postings",
        "ix_fin_postings_company_recurrence_due_id",
        ("company_id", "recurrence_id", "due_date", "id"),
    ),
    (
        "goal_activity_logs",
        "ix_goal_activity_company_period_created",
        ("company_id", "period", "created_at", "id"),
    ),
)

_POSTGRES_ONLY_DDL: tuple[tuple[str, str], ...] = (
    (
        "CREATE INDEX IF NOT EXISTS ix_fin_postings_dre_effective_date "
        "ON financial_postings ("
        "company_id, type, (COALESCE(competence_date, due_date)), dre_subcategory"
        ")",
        "DROP INDEX IF EXISTS ix_fin_postings_dre_effective_date",
    ),
    (
        "CREATE INDEX IF NOT EXISTS ix_tasks_company_active_status "
        "ON tasks (company_id, status, due_date) "
        "WHERE archived_at IS NULL",
        "DROP INDEX IF EXISTS ix_tasks_company_active_status",
    ),
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for table_name, index_name, columns in COMPOSITE_INDEXES:
        if inspector.has_table(table_name):
            op.create_index(
                index_name,
                table_name,
                list(columns),
                unique=False,
                if_not_exists=True,
            )

    if bind.dialect.name == "postgresql":
        for create_sql, _drop_sql in _POSTGRES_ONLY_DDL:
            op.execute(sa.text(create_sql))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if bind.dialect.name == "postgresql":
        for _create_sql, drop_sql in reversed(_POSTGRES_ONLY_DDL):
            op.execute(sa.text(drop_sql))

    for table_name, index_name, _columns in reversed(COMPOSITE_INDEXES):
        if inspector.has_table(table_name):
            op.drop_index(index_name, table_name=table_name, if_exists=True)
