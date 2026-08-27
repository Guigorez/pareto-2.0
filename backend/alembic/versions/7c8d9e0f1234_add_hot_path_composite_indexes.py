"""Add composite indexes for multi-tenant hot paths.

The application consistently scopes these queries by company and then filters
by a period, parent relation, or product key. The previous schema only had
single-column indexes in several of these tables, which made the planner do
extra filtering as data grew.
"""

from typing import Sequence, Union

from alembic import op


revision: str = "7c8d9e0f1234"
down_revision: Union[str, Sequence[str], None] = "6b7c8d9e0f12"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


HOT_PATH_INDEXES = (
    ("sales", "ix_sales_company_issue_date", ("company_id", "issue_date")),
    ("sale_items", "ix_sale_items_company_sale_id", ("company_id", "sale_id")),
    ("ad_spend", "ix_ad_spend_company_spend_date", ("company_id", "spend_date")),
    (
        "ads_product_group_items",
        "ix_ads_group_items_company_sku",
        ("company_id", "product_sku"),
    ),
    ("inventory", "ix_inventory_company_sku", ("company_id", "sku")),
    (
        "purchase_order",
        "ix_purchase_order_company_operation",
        ("company_id", "operation_id"),
    ),
    (
        "purchase_item",
        "ix_purchase_item_company_order",
        ("company_id", "order_id"),
    ),
    (
        "purchase_item",
        "ix_purchase_item_company_sku",
        ("company_id", "product_sku"),
    ),
)


def upgrade() -> None:
    for table_name, index_name, columns in HOT_PATH_INDEXES:
        op.create_index(
            index_name,
            table_name,
            list(columns),
            unique=False,
            if_not_exists=True,
        )


def downgrade() -> None:
    for table_name, index_name, _columns in reversed(HOT_PATH_INDEXES):
        op.drop_index(index_name, table_name=table_name, if_exists=True)
