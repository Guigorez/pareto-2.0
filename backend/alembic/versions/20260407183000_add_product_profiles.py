"""add product profiles

Revision ID: 20260407183000
Revises: 20260407153000
Create Date: 2026-04-07 18:30:00
"""

from alembic import op
import sqlalchemy as sa


revision = "20260407183000"
down_revision = "20260407153000"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "product_profiles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("product_sku", sa.String(), nullable=False),
        sa.Column("display_name", sa.String(), nullable=True),
        sa.Column("image_url", sa.String(), nullable=True),
        sa.Column("weight_kg", sa.Float(), nullable=True),
        sa.Column("height_cm", sa.Float(), nullable=True),
        sa.Column("width_cm", sa.Float(), nullable=True),
        sa.Column("length_cm", sa.Float(), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("company_id", "product_sku", name="uq_product_profiles_company_sku"),
        sqlite_autoincrement=True,
    )
    op.create_index(op.f("ix_product_profiles_company_id"), "product_profiles", ["company_id"], unique=False)
    op.create_index(op.f("ix_product_profiles_product_sku"), "product_profiles", ["product_sku"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_product_profiles_product_sku"), table_name="product_profiles")
    op.drop_index(op.f("ix_product_profiles_company_id"), table_name="product_profiles")
    op.drop_table("product_profiles")
