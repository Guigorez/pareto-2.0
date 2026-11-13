"""Cleanup legacy schema and fix forecast_decisions drift.

Revision ID: 20261113150000
Revises: 20261002150000
Create Date: 2026-11-13 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "20261113150000"
down_revision: Union[str, Sequence[str], None] = "20261002150000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _table_exists(bind: sa.engine.Connection, table_name: str) -> bool:
    return sa.inspect(bind).has_table(table_name)


def _column_names(bind: sa.engine.Connection, table_name: str) -> set[str]:
    return {col["name"] for col in sa.inspect(bind).get_columns(table_name)}


def _index_names(bind: sa.engine.Connection, table_name: str) -> set[str]:
    return {
        idx["name"]
        for idx in sa.inspect(bind).get_indexes(table_name)
        if idx.get("name")
    }


def _drop_fk_on_column(
    bind: sa.engine.Connection,
    table_name: str,
    column_name: str,
    referred_table: str | None = None,
) -> None:
    for fk in sa.inspect(bind).get_foreign_keys(table_name):
        if column_name not in fk.get("constrained_columns", []):
            continue
        if referred_table and fk.get("referred_table") != referred_table:
            continue
        fk_name = fk.get("name")
        if fk_name:
            op.drop_constraint(fk_name, table_name, type_="foreignkey")


def _drop_index_if_exists(
    bind: sa.engine.Connection, table_name: str, index_name: str
) -> None:
    if _table_exists(bind, table_name) and index_name in _index_names(bind, table_name):
        op.drop_index(index_name, table_name=table_name)


def _drop_column_if_exists(
    bind: sa.engine.Connection, table_name: str, column_name: str
) -> None:
    if _table_exists(bind, table_name) and column_name in _column_names(bind, table_name):
        op.drop_column(table_name, column_name)


def upgrade() -> None:
    bind = op.get_bind()

    # 1. Remove legacy sop_sheet_folders and its FK/column on sop_sheet_products.
    if _table_exists(bind, "sop_sheet_products"):
        _drop_fk_on_column(
            bind,
            "sop_sheet_products",
            "folder_id",
            referred_table="sop_sheet_folders",
        )
        _drop_index_if_exists(
            bind, "sop_sheet_products", "ix_sop_sheet_products_folder_id"
        )
        _drop_column_if_exists(bind, "sop_sheet_products", "folder_id")

    if _table_exists(bind, "sop_sheet_folders"):
        op.drop_table("sop_sheet_folders")

    # 2. Remove legacy BetterAuth tables and deprecated Microsoft provider links.
    if _table_exists(bind, "verification"):
        op.drop_table("verification")

    if _table_exists(bind, "session"):
        op.drop_table("session")

    if _table_exists(bind, "account") and "providerId" in _column_names(bind, "account"):
        op.execute(sa.text("DELETE FROM \"account\" WHERE \"providerId\" = 'microsoft'"))

    # 3. Remove legacy user.role_id, role_permissions, and roles tables.
    if _table_exists(bind, "user"):
        _drop_fk_on_column(bind, "user", "role_id")
        for idx in sa.inspect(bind).get_indexes("user"):
            idx_name = idx.get("name")
            if idx_name and idx.get("column_names") == ["role_id"]:
                op.drop_index(idx_name, table_name="user")
        _drop_column_if_exists(bind, "user", "role_id")

    if _table_exists(bind, "role_permissions"):
        op.drop_table("role_permissions")

    if _table_exists(bind, "roles"):
        op.drop_table("roles")

    # 4. Align forecast_decisions table with ForecastDecisionRecord SQLModel.
    if _table_exists(bind, "forecast_decisions"):
        _drop_column_if_exists(bind, "forecast_decisions", "cbm_per_unit")
        _drop_column_if_exists(bind, "forecast_decisions", "weight_kg_per_unit")

        existing_cols = _column_names(bind, "forecast_decisions")
        columns_to_add: list[tuple[str, sa.types.TypeEngine]] = [
            ("modified_quantity", sa.Float()),
            ("reorder_point", sa.Float()),
            ("target_stock", sa.Float()),
            ("economic_order_quantity", sa.Float()),
            ("cost_price", sa.Float()),
            ("estimated_order_value", sa.Float()),
            ("supplier_id", sa.String(length=255)),
            ("supplier_name", sa.String(length=255)),
        ]
        for col_name, col_type in columns_to_add:
            if col_name not in existing_cols:
                op.add_column(
                    "forecast_decisions",
                    sa.Column(col_name, col_type, nullable=True),
                )

    # 5. Drop redundant non-PK / non-unique indexes duplicating unique/PK indexes.
    _drop_index_if_exists(bind, "teams", "ix_teams_id")
    _drop_index_if_exists(bind, "team_members", "ix_team_members_id")
    _drop_index_if_exists(bind, "task_focus_plans", "ix_task_focus_plans_task_id")


def downgrade() -> None:
    # Irreversible cleanup migration: legacy auth/role/folder tables and data are removed.
    pass
