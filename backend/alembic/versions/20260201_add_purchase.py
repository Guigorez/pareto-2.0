
"""Add purchase module

Revision ID: 20260201_add_purchase
Revises: a631bdcce6f6
Create Date: 2026-02-01 12:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
import sqlmodel
from datetime import datetime


# revision identifiers, used by Alembic.
revision = '20260201_add_purchase'
down_revision = 'a631bdcce6f6'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # purchase_ncm_tax
    op.create_table('purchase_ncm_tax',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('ncm_code', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
        sa.Column('ii_rate', sa.Float(), nullable=False),
        sa.Column('ipi_rate', sa.Float(), nullable=False),
        sa.Column('pis_rate', sa.Float(), nullable=False),
        sa.Column('cofins_rate', sa.Float(), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_purchase_ncm_tax_ncm_code'), 'purchase_ncm_tax', ['ncm_code'], unique=True)

    # purchase_import_cost
    op.create_table('purchase_import_cost',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
        sa.Column('value', sa.Float(), nullable=False),
        sa.Column('is_percentage', sa.Boolean(), nullable=False),
        sa.Column('currency', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('name')
    )

    # purchase_order
    op.create_table('purchase_order',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.Column('status', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
        sa.Column('supplier', sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.Column('updated_at', sa.DateTime(), nullable=False),
        sa.Column('exchange_rate', sa.Float(), nullable=False),
        sa.Column('total_products_value', sa.Float(), nullable=False),
        sa.Column('total_freight', sa.Float(), nullable=False),
        sa.Column('total_insurance', sa.Float(), nullable=False),
        sa.Column('total_cif', sa.Float(), nullable=False),
        sa.Column('total_ii', sa.Float(), nullable=False),
        sa.Column('total_ipi', sa.Float(), nullable=False),
        sa.Column('total_pis', sa.Float(), nullable=False),
        sa.Column('total_cofins', sa.Float(), nullable=False),
        sa.Column('total_siscomex', sa.Float(), nullable=False),
        sa.Column('total_di_taxes', sa.Float(), nullable=False),
        sa.Column('total_handling', sa.Float(), nullable=False),
        sa.Column('total_import_cost', sa.Float(), nullable=False),
        sa.Column('final_total_cost', sa.Float(), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )

    # purchase_item
    op.create_table('purchase_item',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('product_name', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
        sa.Column('photo_url', sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.Column('ncm_code', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.Column('quantity', sa.Integer(), nullable=False),
        sa.Column('unit_exw', sa.Float(), nullable=False),
        sa.Column('unit_fob', sa.Float(), nullable=False),
        sa.Column('quantity_per_carton', sa.Integer(), nullable=False),
        sa.Column('carton_quantity', sa.Integer(), nullable=False),
        sa.Column('carton_length', sa.Float(), nullable=False),
        sa.Column('carton_width', sa.Float(), nullable=False),
        sa.Column('carton_height', sa.Float(), nullable=False),
        sa.Column('carton_cbm', sa.Float(), nullable=False),
        sa.Column('carton_net_weight', sa.Float(), nullable=False),
        sa.Column('carton_gross_weight', sa.Float(), nullable=False),
        sa.Column('total_exw', sa.Float(), nullable=False),
        sa.Column('total_fob', sa.Float(), nullable=False),
        sa.Column('fob_30_percent', sa.Float(), nullable=False),
        sa.Column('fob_70_percent', sa.Float(), nullable=False),
        sa.Column('total_cbm', sa.Float(), nullable=False),
        sa.Column('cbm_percent', sa.Float(), nullable=False),
        sa.Column('unit_net_weight', sa.Float(), nullable=False),
        sa.Column('unit_gross_weight', sa.Float(), nullable=False),
        sa.Column('total_net_weight', sa.Float(), nullable=False),
        sa.Column('total_gross_weight', sa.Float(), nullable=False),
        sa.Column('net_weight_percent', sa.Float(), nullable=False),
        sa.Column('freight_cost', sa.Float(), nullable=False),
        sa.Column('freight_di', sa.Float(), nullable=False),
        sa.Column('thc_cost', sa.Float(), nullable=False),
        sa.Column('insurance_cost', sa.Float(), nullable=False),
        sa.Column('insurance_di', sa.Float(), nullable=False),
        sa.Column('customs_value', sa.Float(), nullable=False),
        sa.Column('customs_value_percent', sa.Float(), nullable=False),
        sa.Column('ii_tax_rate', sa.Float(), nullable=False),
        sa.Column('ii_value', sa.Float(), nullable=False),
        sa.Column('ipi_tax_rate', sa.Float(), nullable=False),
        sa.Column('ipi_value', sa.Float(), nullable=False),
        sa.Column('pis_tax_rate', sa.Float(), nullable=False),
        sa.Column('pis_value', sa.Float(), nullable=False),
        sa.Column('cofins_tax_rate', sa.Float(), nullable=False),
        sa.Column('cofins_value', sa.Float(), nullable=False),
        sa.Column('siscomex_value', sa.Float(), nullable=False),
        sa.Column('di_taxes_value', sa.Float(), nullable=False),
        sa.Column('icms_value', sa.Float(), nullable=False),
        sa.Column('icms_rate', sa.Float(), nullable=False),
        sa.Column('handling_cost', sa.Float(), nullable=False),
        sa.Column('inland_cost', sa.Float(), nullable=False),
        sa.Column('extra_cost', sa.Float(), nullable=False),
        sa.Column('total_import_cost', sa.Float(), nullable=False),
        sa.Column('unit_import_cost', sa.Float(), nullable=False),
        sa.Column('final_total_cost', sa.Float(), nullable=False),
        sa.Column('unit_final_cost', sa.Float(), nullable=False),
        sa.Column('sale_price', sa.Float(), nullable=False),
        sa.Column('market_price_comp', sa.Float(), nullable=False),
        sa.Column('margin_contribution', sa.Float(), nullable=False),
        sa.Column('margin_net', sa.Float(), nullable=False),
        sa.Column('markup', sa.Float(), nullable=False),
        sa.Column('ml_link_1', sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.Column('ml_link_2', sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.Column('ml_link_3', sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.Column('order_id', sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(['order_id'], ['purchase_order.id'], ),
        sa.PrimaryKeyConstraint('id')
    )


def downgrade() -> None:
    op.drop_table('purchase_item')
    op.drop_table('purchase_order')
    op.drop_table('purchase_import_cost')
    op.drop_index(op.f('ix_purchase_ncm_tax_ncm_code'), table_name='purchase_ncm_tax')
    op.drop_table('purchase_ncm_tax')
