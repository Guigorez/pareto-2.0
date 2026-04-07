"""Add ADS product groups and group references

Revision ID: 20260407153000
Revises: 20260407123000
Create Date: 2026-04-07 15:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "20260407153000"
down_revision: Union[str, Sequence[str], None] = "20260407123000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "ads_product_groups",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("code", sa.String(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("channel", sa.String(), nullable=False),
        sa.Column("marketplace", sa.String(), nullable=True),
        sa.Column("allocation_rule", sa.String(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "company_id",
            "code",
            "channel",
            name="uq_ads_product_groups_company_code_channel",
        ),
        sqlite_autoincrement=True,
    )
    op.create_index(op.f("ix_ads_product_groups_company_id"), "ads_product_groups", ["company_id"], unique=False)
    op.create_index(op.f("ix_ads_product_groups_code"), "ads_product_groups", ["code"], unique=False)
    op.create_index(op.f("ix_ads_product_groups_channel"), "ads_product_groups", ["channel"], unique=False)
    op.create_index(op.f("ix_ads_product_groups_marketplace"), "ads_product_groups", ["marketplace"], unique=False)
    op.create_index(op.f("ix_ads_product_groups_allocation_rule"), "ads_product_groups", ["allocation_rule"], unique=False)
    op.create_index(op.f("ix_ads_product_groups_status"), "ads_product_groups", ["status"], unique=False)

    op.create_table(
        "ads_product_group_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("group_id", sa.Integer(), nullable=False),
        sa.Column("product_sku", sa.String(), nullable=False),
        sa.Column("allocation_weight", sa.Float(), nullable=True),
        sa.Column("is_primary", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["group_id"], ["ads_product_groups.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "company_id",
            "group_id",
            "product_sku",
            name="uq_ads_product_group_items_company_group_sku",
        ),
        sqlite_autoincrement=True,
    )
    op.create_index(op.f("ix_ads_product_group_items_company_id"), "ads_product_group_items", ["company_id"], unique=False)
    op.create_index(op.f("ix_ads_product_group_items_group_id"), "ads_product_group_items", ["group_id"], unique=False)
    op.create_index(op.f("ix_ads_product_group_items_product_sku"), "ads_product_group_items", ["product_sku"], unique=False)

    op.add_column("ad_spend", sa.Column("ads_group_id", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_ad_spend_ads_group_id"), "ad_spend", ["ads_group_id"], unique=False)
    op.create_foreign_key("fk_ad_spend_ads_group_id", "ad_spend", "ads_product_groups", ["ads_group_id"], ["id"])

    op.add_column("ads_plans", sa.Column("ads_group_id", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_ads_plans_ads_group_id"), "ads_plans", ["ads_group_id"], unique=False)
    op.create_foreign_key("fk_ads_plans_ads_group_id", "ads_plans", "ads_product_groups", ["ads_group_id"], ["id"])

    op.add_column("ads_daily_snapshots", sa.Column("ads_group_id", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_ads_daily_snapshots_ads_group_id"), "ads_daily_snapshots", ["ads_group_id"], unique=False)
    op.create_foreign_key("fk_ads_daily_snapshots_ads_group_id", "ads_daily_snapshots", "ads_product_groups", ["ads_group_id"], ["id"])

    op.add_column("ads_allocation_audit", sa.Column("ads_group_id", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_ads_allocation_audit_ads_group_id"), "ads_allocation_audit", ["ads_group_id"], unique=False)
    op.create_foreign_key("fk_ads_allocation_audit_ads_group_id", "ads_allocation_audit", "ads_product_groups", ["ads_group_id"], ["id"])

    # ADDED: missing column for ads_safety_profile
    op.add_column("ads_safety_profile", sa.Column("ads_group_id", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_ads_safety_profile_ads_group_id"), "ads_safety_profile", ["ads_group_id"], unique=False)
    op.create_foreign_key("fk_ads_safety_profile_ads_group_id", "ads_safety_profile", "ads_product_groups", ["ads_group_id"], ["id"])


def downgrade() -> None:
    op.drop_constraint("fk_ads_allocation_audit_ads_group_id", "ads_allocation_audit", type_="foreignkey")
    op.drop_index(op.f("ix_ads_allocation_audit_ads_group_id"), table_name="ads_allocation_audit")
    op.drop_column("ads_allocation_audit", "ads_group_id")

    # ADDED: missing column for ads_safety_profile
    op.drop_constraint("fk_ads_safety_profile_ads_group_id", "ads_safety_profile", type_="foreignkey")
    op.drop_index(op.f("ix_ads_safety_profile_ads_group_id"), table_name="ads_safety_profile")
    op.drop_column("ads_safety_profile", "ads_group_id")

    op.drop_constraint("fk_ads_daily_snapshots_ads_group_id", "ads_daily_snapshots", type_="foreignkey")
    op.drop_index(op.f("ix_ads_daily_snapshots_ads_group_id"), table_name="ads_daily_snapshots")
    op.drop_column("ads_daily_snapshots", "ads_group_id")

    op.drop_constraint("fk_ads_plans_ads_group_id", "ads_plans", type_="foreignkey")
    op.drop_index(op.f("ix_ads_plans_ads_group_id"), table_name="ads_plans")
    op.drop_column("ads_plans", "ads_group_id")

    op.drop_constraint("fk_ad_spend_ads_group_id", "ad_spend", type_="foreignkey")
    op.drop_index(op.f("ix_ad_spend_ads_group_id"), table_name="ad_spend")
    op.drop_column("ad_spend", "ads_group_id")

    op.drop_index(op.f("ix_ads_product_group_items_product_sku"), table_name="ads_product_group_items")
    op.drop_index(op.f("ix_ads_product_group_items_group_id"), table_name="ads_product_group_items")
    op.drop_index(op.f("ix_ads_product_group_items_company_id"), table_name="ads_product_group_items")
    op.drop_table("ads_product_group_items")

    op.drop_index(op.f("ix_ads_product_groups_status"), table_name="ads_product_groups")
    op.drop_index(op.f("ix_ads_product_groups_allocation_rule"), table_name="ads_product_groups")
    op.drop_index(op.f("ix_ads_product_groups_marketplace"), table_name="ads_product_groups")
    op.drop_index(op.f("ix_ads_product_groups_channel"), table_name="ads_product_groups")
    op.drop_index(op.f("ix_ads_product_groups_code"), table_name="ads_product_groups")
    op.drop_index(op.f("ix_ads_product_groups_company_id"), table_name="ads_product_groups")
    op.drop_table("ads_product_groups")
