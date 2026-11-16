"""Persist independent ADS sources and import receipts.

Revision ID: 20261116120000
Revises: 20261113160000
"""
from alembic import op
import sqlalchemy as sa

revision = "20261116120000"
down_revision = "20261113160000"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "import_managed" not in {c["name"] for c in inspector.get_columns("ad_spend")}:
        op.add_column("ad_spend", sa.Column("import_managed", sa.Boolean(), nullable=False, server_default=sa.false()))
    if not inspector.has_table("ads_import_batches"):
        op.create_table("ads_import_batches",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("company_id", sa.Integer(), nullable=False, index=True),
            sa.Column("channel", sa.String(), nullable=False),
            sa.Column("spend_date", sa.Date(), nullable=False),
            sa.Column("filename", sa.String(), nullable=False),
            sa.Column("file_sha256", sa.String(), nullable=False),
            sa.Column("semantic_sha256", sa.String(), nullable=False),
            sa.Column("resolution", sa.String(), nullable=False),
            sa.Column("distinct_sources_confirmed", sa.Boolean(), nullable=False),
            sa.Column("changes_json", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )
    if not inspector.has_table("ads_import_contributions"):
        op.create_table("ads_import_contributions",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("company_id", sa.Integer(), nullable=False, index=True),
            sa.Column("channel", sa.String(), nullable=False),
            sa.Column("spend_date", sa.Date(), nullable=False),
            sa.Column("source_key", sa.String(), nullable=False),
            sa.Column("external_id", sa.String(), nullable=False),
            sa.Column("product_sku", sa.String(), nullable=False),
            sa.Column("ad_spend_id", sa.Integer(), sa.ForeignKey("ad_spend.id"), nullable=False, index=True),
            sa.Column("batch_id", sa.Integer(), sa.ForeignKey("ads_import_batches.id"), nullable=True),
            sa.Column("report_type", sa.String(), nullable=False),
            sa.Column("revision", sa.Integer(), nullable=False),
            sa.Column("metrics_json", sa.Text(), nullable=False),
            sa.UniqueConstraint("company_id", "channel", "spend_date", "source_key", "external_id", name="uq_ads_import_contribution_origin"),
        )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("ads_import_contributions"):
        op.drop_table("ads_import_contributions")
    if inspector.has_table("ads_import_batches"):
        op.drop_table("ads_import_batches")
    if "import_managed" in {c["name"] for c in inspector.get_columns("ad_spend")}:
        op.drop_column("ad_spend", "import_managed")
