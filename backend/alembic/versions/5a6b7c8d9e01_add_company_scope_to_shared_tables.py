"""Add company scope to shared tenant tables.

The application already supports multiple companies, but a few older tables
were created without a tenant key.  Existing rows are assigned to the first
active company so the migration is deterministic; rows can be remapped later
if the legacy data contains more than one company's records.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "5a6b7c8d9e01"
down_revision: Union[str, Sequence[str], None] = "4f8a1d2c9e70"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


SIMPLE_TABLES = (
    "tasks",
    "calendar_events",
    "board_columns",
    "refunds",
    "notifications",
)
RELATIONAL_TABLES = ("purchase_order", "purchase_item_variant")
ALL_TABLES = SIMPLE_TABLES + RELATIONAL_TABLES


def _legacy_company_expression() -> str:
    return (
        "COALESCE("
        "(SELECT MIN(id) FROM companies WHERE is_active = TRUE), "
        "(SELECT MIN(id) FROM companies), 1"
        ")"
    )


def _add_company_column(table_name: str) -> None:
    op.add_column(
        table_name,
        sa.Column("company_id", sa.Integer(), nullable=True),
    )


def _finish_company_column(table_name: str) -> None:
    constraint_name = f"fk_{table_name}_company_id"
    index_name = f"ix_{table_name}_company_id"
    inspector = sa.inspect(op.get_bind())
    columns = {
        column["name"]: column for column in inspector.get_columns(table_name)
    }
    foreign_keys = inspector.get_foreign_keys(table_name)
    indexes = inspector.get_indexes(table_name)
    has_company_foreign_key = any(
        foreign_key.get("referred_table") == "companies"
        and foreign_key.get("constrained_columns") == ["company_id"]
        for foreign_key in foreign_keys
    )
    has_company_index = any(
        index.get("name") == index_name
        or index.get("column_names") == ["company_id"]
        for index in indexes
    )
    with op.batch_alter_table(table_name) as batch_op:
        if columns.get("company_id", {}).get("nullable", True):
            batch_op.alter_column(
                "company_id",
                existing_type=sa.Integer(),
                nullable=False,
            )
        if not has_company_foreign_key:
            batch_op.create_foreign_key(
                constraint_name,
                "companies",
                ["company_id"],
                ["id"],
            )
        if not has_company_index:
            batch_op.create_index(index_name, ["company_id"])


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    existing_tables = set(inspector.get_table_names())
    tables_to_migrate = [table for table in ALL_TABLES if table in existing_tables]

    for table_name in tables_to_migrate:
        existing_columns = {column["name"] for column in inspector.get_columns(table_name)}
        if "company_id" not in existing_columns:
            _add_company_column(table_name)

    legacy_company = _legacy_company_expression()
    for table_name in SIMPLE_TABLES:
        if table_name in tables_to_migrate:
            op.execute(
                sa.text(
                    f"UPDATE {table_name} "
                    f"SET company_id = {legacy_company} "
                    "WHERE company_id IS NULL"
                )
            )

    if {
        "purchase_order",
        "purchase_import_operation",
    }.issubset(existing_tables):
        op.execute(
            sa.text(
                "UPDATE purchase_order "
                "SET company_id = COALESCE("
                "(SELECT company_id FROM purchase_import_operation "
                "WHERE purchase_import_operation.id = purchase_order.operation_id), "
                f"{legacy_company}) "
                "WHERE company_id IS NULL"
            )
        )

    if {
        "purchase_item_variant",
        "purchase_item",
    }.issubset(existing_tables):
        op.execute(
            sa.text(
                "UPDATE purchase_item_variant "
                "SET company_id = COALESCE("
                "(SELECT company_id FROM purchase_item "
                "WHERE purchase_item.id = purchase_item_variant.item_id), "
                f"{legacy_company}) "
                "WHERE company_id IS NULL"
            )
        )

    for table_name in tables_to_migrate:
        _finish_company_column(table_name)


def downgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    existing_tables = set(inspector.get_table_names())

    for table_name in reversed(ALL_TABLES):
        if table_name not in existing_tables:
            continue
        inspector = sa.inspect(op.get_bind())
        columns = {column["name"] for column in inspector.get_columns(table_name)}
        foreign_keys = {
            foreign_key.get("name") for foreign_key in inspector.get_foreign_keys(table_name)
        }
        indexes = {index.get("name") for index in inspector.get_indexes(table_name)}
        with op.batch_alter_table(table_name) as batch_op:
            if f"fk_{table_name}_company_id" in foreign_keys:
                batch_op.drop_constraint(f"fk_{table_name}_company_id", type_="foreignkey")
            if f"ix_{table_name}_company_id" in indexes:
                batch_op.drop_index(f"ix_{table_name}_company_id")
            if "company_id" in columns:
                batch_op.drop_column("company_id")
