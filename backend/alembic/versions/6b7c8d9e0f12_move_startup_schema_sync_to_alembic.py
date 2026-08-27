"""Move public startup schema repairs into an explicit migration.

Older releases repaired drift with ``ALTER TABLE`` statements on every
startup. This revision makes those repairs deploy-time operations. It is
defensive because some installations already contain part of the schema from
the legacy startup path.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "6b7c8d9e0f12"
down_revision: Union[str, Sequence[str], None] = "5a6b7c8d9e01"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


TABLE_COLUMNS: dict[str, tuple[sa.Column, ...]] = {
    "sales": (
        sa.Column("real_freight", sa.Float(), nullable=True),
        sa.Column("marketplace_order_id", sa.Text(), nullable=True),
        sa.Column("consolidated_at", sa.DateTime(), nullable=True),
    ),
    "ad_spend": (
        sa.Column("ads_consolidated_at", sa.DateTime(), nullable=True),
        sa.Column("ads_group_id", sa.Integer(), nullable=True),
        sa.Column("add_to_cart", sa.Integer(), nullable=True),
    ),
    "ads_plans": (sa.Column("ads_group_id", sa.Integer(), nullable=True),),
    "ads_daily_snapshots": (
        sa.Column("ads_group_id", sa.Integer(), nullable=True),
    ),
    "ads_allocation_audit": (
        sa.Column("ads_group_id", sa.Integer(), nullable=True),
    ),
    "product_profiles": (
        sa.Column("is_hidden", sa.Boolean(), nullable=True),
        sa.Column("cost_price", sa.Float(), nullable=True),
        sa.Column("shopee_product_id", sa.String(255), nullable=True),
    ),
    "ads_product_groups": (
        sa.Column("shopee_product_id", sa.String(255), nullable=True),
    ),
    "purchase_item_variant": (
        sa.Column("margin_no_difal", sa.Float(), nullable=True),
        sa.Column("margin_no_difal_percent", sa.Float(), nullable=True),
        sa.Column("sku", sa.Text(), nullable=True),
    ),
    "purchase_definitive_cost": (
        sa.Column("dynamic_costs", sa.JSON(), nullable=True),
    ),
    "financial_postings": (
        sa.Column("category_id", sa.Integer(), nullable=True),
        sa.Column("dre_subcategory", sa.Text(), nullable=True),
        sa.Column("competence_date", sa.Date(), nullable=True),
        sa.Column("recurrence_id", sa.Text(), nullable=True),
        sa.Column("recurrence_period", sa.Text(), nullable=True),
        sa.Column("payment_date", sa.Date(), nullable=True),
        sa.Column("fines", sa.Numeric(12, 2), nullable=True),
        sa.Column("interest", sa.Numeric(12, 2), nullable=True),
    ),
}


INDEXES = (
    ("sale_items", "ix_sale_items_sale_id", ("sale_id",)),
    ("sale_items", "ix_sale_items_company_id", ("company_id",)),
    (
        "financial_postings",
        "ix_financial_postings_category_id",
        ("category_id",),
    ),
)


def _table_columns(table_name: str) -> set[str]:
    inspector = sa.inspect(op.get_bind())
    return {column["name"] for column in inspector.get_columns(table_name)}


def _existing_tables() -> set[str]:
    return set(sa.inspect(op.get_bind()).get_table_names())


def upgrade() -> None:
    existing_tables = _existing_tables()

    for table_name, columns in TABLE_COLUMNS.items():
        if table_name not in existing_tables:
            continue
        existing_columns = _table_columns(table_name)
        for column in columns:
            if column.name not in existing_columns:
                op.add_column(table_name, column.copy())

    bind = op.get_bind()
    if "sales" in existing_tables:
        bind.execute(
            sa.text(
                "UPDATE sales SET channel = TRIM(channel) "
                "WHERE channel IS NOT NULL AND channel != TRIM(channel)"
            )
        )

    for table_name, index_name, columns in INDEXES:
        if table_name not in existing_tables:
            continue
        existing_indexes = {
            index.get("name") for index in sa.inspect(bind).get_indexes(table_name)
        }
        if index_name not in existing_indexes:
            op.create_index(index_name, table_name, list(columns), unique=False)

    for table_name, column_name, value in (
        ("ad_spend", "add_to_cart", 0),
        ("product_profiles", "is_hidden", False),
    ):
        if table_name in existing_tables and column_name in _table_columns(table_name):
            bind.execute(
                sa.text(
                    f"UPDATE {table_name} SET {column_name} = :value "
                    f"WHERE {column_name} IS NULL"
                ),
                {"value": value},
            )


def downgrade() -> None:
    # Some columns may have been created by the legacy startup path before
    # this revision. Dropping them during downgrade would be unsafe.
    pass
