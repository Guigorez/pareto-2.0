"""Drop guilhermina_reports and nala_reports tables.

Revision ID: 20261124150000
Revises: 20261124100000
Create Date: 2026-11-24 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "20261124150000"
down_revision: Union[str, Sequence[str], None] = "20261124100000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _table_exists(bind: sa.engine.Connection, table_name: str) -> bool:
    return sa.inspect(bind).has_table(table_name)


def upgrade() -> None:
    bind = op.get_bind()

    if _table_exists(bind, "guilhermina_reports"):
        op.drop_table("guilhermina_reports")

    if _table_exists(bind, "nala_reports"):
        op.drop_table("nala_reports")


def downgrade() -> None:
    bind = op.get_bind()

    if not _table_exists(bind, "guilhermina_reports"):
        op.create_table(
            "guilhermina_reports",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("agent_type", sa.String(), nullable=False, server_default="luneta"),
            sa.Column("period", sa.String(), nullable=False),
            sa.Column("macro_json", sa.String(), nullable=False, server_default="{}"),
            sa.Column("micro_json", sa.String(), nullable=False, server_default="{}"),
            sa.Column("generated_by", sa.String(), nullable=False, server_default="cron_8am"),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )
        op.create_index("ix_guilhermina_reports_company_id", "guilhermina_reports", ["company_id"])
        op.create_index("ix_guilhermina_reports_agent_type", "guilhermina_reports", ["agent_type"])
        op.create_index("ix_guilhermina_reports_period", "guilhermina_reports", ["period"])

    if not _table_exists(bind, "nala_reports"):
        op.create_table(
            "nala_reports",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("report_type", sa.String(), nullable=False),
            sa.Column("reference_id", sa.String(), nullable=False),
            sa.Column("report_json", sa.String(), nullable=False, server_default="{}"),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )
        op.create_index("ix_nala_reports_company_id", "nala_reports", ["company_id"])
        op.create_index("ix_nala_reports_report_type", "nala_reports", ["report_type"])
        op.create_index("ix_nala_reports_reference_id", "nala_reports", ["reference_id"])
