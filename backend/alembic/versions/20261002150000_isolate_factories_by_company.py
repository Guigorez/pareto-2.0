"""isolate_factories_by_company

Revision ID: 20261002150000
Revises: 20261002140000
Create Date: 2026-10-02 15:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '20261002150000'
down_revision = '20261002140000'
branch_labels = None
depends_on = None


def upgrade():
    # 1. Add nullable company_id column to purchase_supplier_factory
    op.add_column(
        'purchase_supplier_factory',
        sa.Column('company_id', sa.Integer(), nullable=True)
    )

    # 2. Add nullable company_id column to mold_factory
    op.add_column(
        'mold_factory',
        sa.Column('company_id', sa.Integer(), nullable=True)
    )

    # 3. Migrate existing records to Novoon (company_id=2) where Runchen operates
    op.execute("UPDATE purchase_supplier_factory SET company_id = 2 WHERE company_id IS NULL")
    op.execute("UPDATE mold_factory SET company_id = 2 WHERE company_id IS NULL")

    # 4. Set NOT NULL and create index for purchase_supplier_factory
    op.alter_column('purchase_supplier_factory', 'company_id', nullable=False)
    op.create_index(
        'ix_purchase_supplier_factory_company_id',
        'purchase_supplier_factory',
        ['company_id']
    )

    # 5. Set NOT NULL and create index for mold_factory
    op.alter_column('mold_factory', 'company_id', nullable=False)
    op.create_index(
        'ix_mold_factory_company_id',
        'mold_factory',
        ['company_id']
    )


def downgrade():
    op.drop_index('ix_mold_factory_company_id', table_name='mold_factory')
    op.drop_column('mold_factory', 'company_id')

    op.drop_index('ix_purchase_supplier_factory_company_id', table_name='purchase_supplier_factory')
    op.drop_column('purchase_supplier_factory', 'company_id')
