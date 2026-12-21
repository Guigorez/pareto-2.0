"""Create Romaneio tables.

Revision ID: 20261201160000
Revises: 20261124150000
"""
import sqlalchemy as sa
from alembic import op

revision = "20261201160000"
down_revision = "20261124150000"
branch_labels = None
depends_on = None

def upgrade():
    bind = op.get_bind()
    if not sa.inspect(bind).has_table('romaneio_import_batches'):
        op.create_table('romaneio_import_batches',
            sa.Column('id', sa.Integer(), nullable=False, primary_key=True),
            sa.Column('company_id', sa.Integer(), sa.ForeignKey('companies.id'), nullable=False),
            sa.Column('marketplace', sa.String(), nullable=False),
            sa.Column('source_type', sa.String(), nullable=False),
            sa.Column('filename', sa.String(), nullable=False),
            sa.Column('file_hash', sa.String(), nullable=False),
            sa.Column('total_rows', sa.Integer(), nullable=False),
            sa.Column('imported_rows', sa.Integer(), nullable=False),
            sa.Column('updated_rows', sa.Integer(), nullable=False),
            sa.Column('skipped_rows', sa.Integer(), nullable=False),
            sa.Column('skipped_summary_json', sa.Text(), nullable=False),
            sa.Column('uploaded_by', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
        )
        op.create_index('ix_romaneio_import_batches_company_id', 'romaneio_import_batches', ['company_id'])
    if not sa.inspect(bind).has_table('romaneio_items'):
        op.create_table('romaneio_items',
            sa.Column('id', sa.Integer(), nullable=False, primary_key=True),
            sa.Column('company_id', sa.Integer(), sa.ForeignKey('companies.id'), nullable=False),
            sa.Column('marketplace', sa.String(), nullable=False),
            sa.Column('order_id', sa.String(), nullable=False),
            sa.Column('return_id', sa.String(), nullable=True),
            sa.Column('sku', sa.String(), nullable=False),
            sa.Column('parent_sku', sa.String(), nullable=True),
            sa.Column('product_name', sa.String(), nullable=True),
            sa.Column('variation_name', sa.String(), nullable=True),
            sa.Column('quantity', sa.Integer(), nullable=False),
            sa.Column('returned_quantity', sa.Integer(), nullable=False),
            sa.Column('source_types_json', sa.Text(), nullable=False),
            sa.Column('expects_physical_return', sa.Boolean(), nullable=False),
            sa.Column('shopee_order_status', sa.String(), nullable=True),
            sa.Column('shopee_return_status', sa.String(), nullable=True),
            sa.Column('shopee_solution', sa.String(), nullable=True),
            sa.Column('shopee_failed_delivery_status', sa.String(), nullable=True),
            sa.Column('shopee_return_reason', sa.String(), nullable=True),
            sa.Column('cancellation_reason', sa.String(), nullable=True),
            sa.Column('buyer_return_notes', sa.Text(), nullable=True),
            sa.Column('revised_reason', sa.String(), nullable=True),
            sa.Column('logistics_responsibility', sa.String(), nullable=True),
            sa.Column('outbound_tracking_code', sa.String(), nullable=True),
            sa.Column('return_tracking_code', sa.String(), nullable=True),
            sa.Column('return_shipping_option', sa.String(), nullable=True),
            sa.Column('return_tracking_status', sa.String(), nullable=True),
            sa.Column('order_created_at', sa.DateTime(), nullable=True),
            sa.Column('shipped_at', sa.DateTime(), nullable=True),
            sa.Column('return_requested_at', sa.DateTime(), nullable=True),
            sa.Column('return_delivered_at', sa.DateTime(), nullable=True),
            sa.Column('seller_action_due_at', sa.DateTime(), nullable=True),
            sa.Column('refund_amount', sa.Numeric(precision=14, scale=2, asdecimal=False), nullable=True),
            sa.Column('order_paid_amount', sa.Numeric(precision=14, scale=2, asdecimal=False), nullable=True),
            sa.Column('compensation_amount', sa.Numeric(precision=14, scale=2, asdecimal=False), nullable=True),
            sa.Column('validation_status', sa.String(), nullable=False),
            sa.Column('validation_notes', sa.Text(), nullable=True),
            sa.Column('validated_by', sa.String(), nullable=True),
            sa.Column('validated_at', sa.DateTime(), nullable=True),
            sa.Column('lisa_status', sa.String(), nullable=False),
            sa.Column('lisa_received_at', sa.DateTime(), nullable=True),
            sa.Column('lisa_reference', sa.String(), nullable=True),
            sa.Column('lisa_notes', sa.Text(), nullable=True),
            sa.Column('lisa_updated_by', sa.String(), nullable=True),
            sa.Column('lisa_updated_at', sa.DateTime(), nullable=True),
            sa.Column('last_batch_id', sa.Integer(), sa.ForeignKey('romaneio_import_batches.id'), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.UniqueConstraint("company_id", "marketplace", "order_id", "sku", name="uq_romaneio_item_identity"),
        )
        op.create_index('ix_romaneio_items_company_id', 'romaneio_items', ['company_id'])
        op.create_index('ix_romaneio_items_order_id', 'romaneio_items', ['order_id'])
        op.create_index('ix_romaneio_items_outbound_tracking_code', 'romaneio_items', ['outbound_tracking_code'])
        op.create_index('ix_romaneio_items_return_id', 'romaneio_items', ['return_id'])
        op.create_index('ix_romaneio_items_return_tracking_code', 'romaneio_items', ['return_tracking_code'])
        op.create_index('ix_romaneio_items_sku', 'romaneio_items', ['sku'])
    if not sa.inspect(bind).has_table('romaneio_evidences'):
        op.create_table('romaneio_evidences',
            sa.Column('id', sa.Integer(), nullable=False, primary_key=True),
            sa.Column('company_id', sa.Integer(), sa.ForeignKey('companies.id'), nullable=False),
            sa.Column('item_id', sa.Integer(), sa.ForeignKey('romaneio_items.id', ondelete="CASCADE"), nullable=False),
            sa.Column('kind', sa.String(), nullable=False),
            sa.Column('file_name', sa.String(), nullable=False),
            sa.Column('stored_name', sa.String(), nullable=False),
            sa.Column('mime_type', sa.String(), nullable=False),
            sa.Column('size_bytes', sa.Integer(), nullable=False),
            sa.Column('caption', sa.String(), nullable=True),
            sa.Column('uploaded_by', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
        )
        op.create_index('ix_romaneio_evidences_company_id', 'romaneio_evidences', ['company_id'])
        op.create_index('ix_romaneio_evidences_item_id', 'romaneio_evidences', ['item_id'])

def downgrade():
    bind = op.get_bind()
    if sa.inspect(bind).has_table('romaneio_evidences'):
        op.drop_table('romaneio_evidences')
    if sa.inspect(bind).has_table('romaneio_items'):
        op.drop_table('romaneio_items')
    if sa.inspect(bind).has_table('romaneio_import_batches'):
        op.drop_table('romaneio_import_batches')
