"""Add missing foreign key and tenant isolation indexes.

Revision ID: 20261120150000
Revises: 20261119160000
"""

from alembic import op
import sqlalchemy as sa


revision = "20261120150000"
down_revision = "20261119160000"
branch_labels = None
depends_on = None


_INDEXES: list[tuple[str, str, list[str]]] = [
    ("ix_user_companies_company_id", "user_companies", ["company_id"]),
    ("ix_team_members_team_id", "team_members", ["team_id"]),
    ("ix_team_companies_company_id", "team_companies", ["company_id"]),
    ("ix_purchase_order_operation_id", "purchase_order", ["operation_id"]),
    ("ix_purchase_item_order_id", "purchase_item", ["order_id"]),
    ("ix_purchase_item_operation_id", "purchase_item", ["operation_id"]),
    ("ix_purchase_item_variant_item_id", "purchase_item_variant", ["item_id"]),
    ("ix_purchase_operation_document_operation_id", "purchase_operation_document", ["operation_id"]),
    ("ix_sale_items_consolidation_upload_id", "sale_items", ["consolidation_upload_id"]),
    ("ix_ads_import_contributions_batch_id", "ads_import_contributions", ["batch_id"]),
]


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for index_name, table_name, columns in _INDEXES:
        if inspector.has_table(table_name):
            op.create_index(index_name, table_name, columns, if_not_exists=True)


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for index_name, table_name, _ in reversed(_INDEXES):
        if inspector.has_table(table_name):
            op.drop_index(index_name, table_name=table_name, if_exists=True)
