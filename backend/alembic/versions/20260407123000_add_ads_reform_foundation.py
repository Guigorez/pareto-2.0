"""Add ADS reform foundation tables

Revision ID: 20260407123000
Revises: c922fdddc246
Create Date: 2026-04-07 12:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "20260407123000"
down_revision: Union[str, Sequence[str], None] = "c922fdddc246"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("ad_spend", sa.Column("ads_consolidated_at", sa.DateTime(), nullable=True))

    op.create_table(
        "ads_plans",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("product_sku", sa.String(), nullable=False),
        sa.Column("channel", sa.String(), nullable=False),
        sa.Column("marketplace", sa.String(), nullable=True),
        sa.Column("period_type", sa.String(), nullable=False),
        sa.Column("period_start", sa.Date(), nullable=False),
        sa.Column("period_end", sa.Date(), nullable=False),
        sa.Column("budget_amount", sa.Float(), nullable=False),
        sa.Column("target_acos", sa.Float(), nullable=True),
        sa.Column("target_tacos", sa.Float(), nullable=True),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "company_id",
            "product_sku",
            "channel",
            "period_type",
            "period_start",
            name="uq_ads_plans_company_sku_channel_period",
        ),
        sqlite_autoincrement=True,
    )
    op.create_index(op.f("ix_ads_plans_company_id"), "ads_plans", ["company_id"], unique=False)
    op.create_index(op.f("ix_ads_plans_product_sku"), "ads_plans", ["product_sku"], unique=False)
    op.create_index(op.f("ix_ads_plans_channel"), "ads_plans", ["channel"], unique=False)
    op.create_index(op.f("ix_ads_plans_marketplace"), "ads_plans", ["marketplace"], unique=False)
    op.create_index(op.f("ix_ads_plans_period_type"), "ads_plans", ["period_type"], unique=False)
    op.create_index(op.f("ix_ads_plans_period_start"), "ads_plans", ["period_start"], unique=False)
    op.create_index(op.f("ix_ads_plans_period_end"), "ads_plans", ["period_end"], unique=False)
    op.create_index(op.f("ix_ads_plans_status"), "ads_plans", ["status"], unique=False)

    op.create_table(
        "ads_daily_snapshots",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("snapshot_date", sa.Date(), nullable=False),
        sa.Column("product_sku", sa.String(), nullable=False),
        sa.Column("channel", sa.String(), nullable=False),
        sa.Column("marketplace", sa.String(), nullable=True),
        sa.Column("budget_amount", sa.Float(), nullable=False),
        sa.Column("spent_amount", sa.Float(), nullable=False),
        sa.Column("gross_orders", sa.Integer(), nullable=False),
        sa.Column("gross_orders_with_ads", sa.Integer(), nullable=False),
        sa.Column("gross_revenue", sa.Float(), nullable=False),
        sa.Column("valid_orders", sa.Integer(), nullable=False),
        sa.Column("valid_orders_with_ads", sa.Integer(), nullable=False),
        sa.Column("valid_revenue", sa.Float(), nullable=False),
        sa.Column("cancelled_orders", sa.Integer(), nullable=False),
        sa.Column("cancelled_revenue", sa.Float(), nullable=False),
        sa.Column("acos_gross", sa.Float(), nullable=True),
        sa.Column("acos_valid", sa.Float(), nullable=True),
        sa.Column("tacos_gross", sa.Float(), nullable=True),
        sa.Column("tacos_valid", sa.Float(), nullable=True),
        sa.Column("safety_buffer_percent", sa.Float(), nullable=False),
        sa.Column("acos_adjusted", sa.Float(), nullable=True),
        sa.Column("tacos_adjusted", sa.Float(), nullable=True),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("calc_version", sa.Integer(), nullable=False),
        sa.Column("last_reprocessed_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "company_id",
            "snapshot_date",
            "product_sku",
            "channel",
            name="uq_ads_snapshot_company_date_sku_channel",
        ),
        sqlite_autoincrement=True,
    )
    op.create_index(op.f("ix_ads_daily_snapshots_company_id"), "ads_daily_snapshots", ["company_id"], unique=False)
    op.create_index(op.f("ix_ads_daily_snapshots_snapshot_date"), "ads_daily_snapshots", ["snapshot_date"], unique=False)
    op.create_index(op.f("ix_ads_daily_snapshots_product_sku"), "ads_daily_snapshots", ["product_sku"], unique=False)
    op.create_index(op.f("ix_ads_daily_snapshots_channel"), "ads_daily_snapshots", ["channel"], unique=False)
    op.create_index(op.f("ix_ads_daily_snapshots_marketplace"), "ads_daily_snapshots", ["marketplace"], unique=False)
    op.create_index(op.f("ix_ads_daily_snapshots_status"), "ads_daily_snapshots", ["status"], unique=False)

    op.create_table(
        "ads_allocation_audit",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("snapshot_date", sa.Date(), nullable=False),
        sa.Column("product_sku", sa.String(), nullable=False),
        sa.Column("sale_id", sa.Integer(), nullable=False),
        sa.Column("allocation_method", sa.String(), nullable=False),
        sa.Column("allocated_ads_cost", sa.Float(), nullable=False),
        sa.Column("source_spent", sa.Float(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["sale_id"], ["sales.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "company_id",
            "snapshot_date",
            "product_sku",
            "sale_id",
            name="uq_ads_allocation_company_date_sku_sale",
        ),
        sqlite_autoincrement=True,
    )
    op.create_index(op.f("ix_ads_allocation_audit_company_id"), "ads_allocation_audit", ["company_id"], unique=False)
    op.create_index(op.f("ix_ads_allocation_audit_snapshot_date"), "ads_allocation_audit", ["snapshot_date"], unique=False)
    op.create_index(op.f("ix_ads_allocation_audit_product_sku"), "ads_allocation_audit", ["product_sku"], unique=False)
    op.create_index(op.f("ix_ads_allocation_audit_sale_id"), "ads_allocation_audit", ["sale_id"], unique=False)

    op.create_table(
        "ads_safety_profile",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("product_sku", sa.String(), nullable=False),
        sa.Column("min_safety_stock", sa.Float(), nullable=False, server_default="0"),
        sa.Column("max_ads_spend_daily", sa.Float(), nullable=False, server_default="0"),
        sa.Column("suggested_buffer_percent", sa.Float(), nullable=False, server_default="0.1"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "company_id",
            "product_sku",
            name="uq_ads_safety_company_sku",
        ),
        sqlite_autoincrement=True,
    )
    op.create_index(op.f("ix_ads_safety_profile_company_id"), "ads_safety_profile", ["company_id"], unique=False)
    op.create_index(op.f("ix_ads_safety_profile_product_sku"), "ads_safety_profile", ["product_sku"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_ads_safety_profile_window_days"), table_name="ads_safety_profile")
    op.drop_index(op.f("ix_ads_safety_profile_marketplace"), table_name="ads_safety_profile")
    op.drop_index(op.f("ix_ads_safety_profile_channel"), table_name="ads_safety_profile")
    op.drop_index(op.f("ix_ads_safety_profile_product_sku"), table_name="ads_safety_profile")
    op.drop_index(op.f("ix_ads_safety_profile_company_id"), table_name="ads_safety_profile")
    op.drop_table("ads_safety_profile")

    op.drop_index(op.f("ix_ads_allocation_audit_sale_id"), table_name="ads_allocation_audit")
    op.drop_index(op.f("ix_ads_allocation_audit_product_sku"), table_name="ads_allocation_audit")
    op.drop_index(op.f("ix_ads_allocation_audit_snapshot_date"), table_name="ads_allocation_audit")
    op.drop_index(op.f("ix_ads_allocation_audit_company_id"), table_name="ads_allocation_audit")
    op.drop_table("ads_allocation_audit")

    op.drop_index(op.f("ix_ads_daily_snapshots_status"), table_name="ads_daily_snapshots")
    op.drop_index(op.f("ix_ads_daily_snapshots_marketplace"), table_name="ads_daily_snapshots")
    op.drop_index(op.f("ix_ads_daily_snapshots_channel"), table_name="ads_daily_snapshots")
    op.drop_index(op.f("ix_ads_daily_snapshots_product_sku"), table_name="ads_daily_snapshots")
    op.drop_index(op.f("ix_ads_daily_snapshots_snapshot_date"), table_name="ads_daily_snapshots")
    op.drop_index(op.f("ix_ads_daily_snapshots_company_id"), table_name="ads_daily_snapshots")
    op.drop_table("ads_daily_snapshots")

    op.drop_index(op.f("ix_ads_plans_status"), table_name="ads_plans")
    op.drop_index(op.f("ix_ads_plans_period_end"), table_name="ads_plans")
    op.drop_index(op.f("ix_ads_plans_period_start"), table_name="ads_plans")
    op.drop_index(op.f("ix_ads_plans_period_type"), table_name="ads_plans")
    op.drop_index(op.f("ix_ads_plans_marketplace"), table_name="ads_plans")
    op.drop_index(op.f("ix_ads_plans_channel"), table_name="ads_plans")
    op.drop_index(op.f("ix_ads_plans_product_sku"), table_name="ads_plans")
    op.drop_index(op.f("ix_ads_plans_company_id"), table_name="ads_plans")
    op.drop_table("ads_plans")

    op.drop_column("ad_spend", "ads_consolidated_at")
