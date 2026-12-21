"""Database audit optimization and hygiene reconciliation.

Revision ID: 20261221190000
Revises: 20261221120000

This revision is idempotent and supported on both SQLite (used by the migration
regression tests) and PostgreSQL (production/Neon). It reconciles schema drift
found during the database audit:

* Ensures ``romaneio_items.cancellation_reason`` exists.
* Removes legacy RBAC leftovers (``roles``, ``role_permissions`` and
  ``"user".role_id``) when present.
* Drops duplicate indexes left behind by earlier sync runs.
* Adds the composite indexes backing hot tenant-scoped lookups.
* On PostgreSQL, creates the ``v_sku_master`` and ``v_sku_daily_sales`` views.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261221190000"
down_revision = "20261221120000"
branch_labels = None
depends_on = None


#: (table, index_name, columns, postgres_only)
COMPOSITE_INDEXES: tuple[tuple[str, str, tuple[str, ...], bool], ...] = (
    (
        "account",
        "ix_account_provider_account_user",
        ("providerId", "accountId"),
        True,
    ),
    (
        "team_members",
        "ix_team_members_user_id_team_id",
        ("user_id", "team_id"),
        False,
    ),
    (
        "team_companies",
        "ix_team_companies_company_team",
        ("company_id", "team_id"),
        False,
    ),
    (
        "user_companies",
        "ix_user_companies_company_user",
        ("company_id", "user_id"),
        False,
    ),
    (
        "user_responsibility_assignments",
        "ix_ura_company_user_active",
        ("company_id", "user_id", "is_active"),
        False,
    ),
    (
        "user_access_role_assignments",
        "ix_uara_company_user_active",
        ("company_id", "user_id", "is_active"),
        False,
    ),
    (
        "organization_team_memberships",
        "ix_otm_company_user_active",
        ("company_id", "user_id", "is_active"),
        False,
    ),
    (
        "inventory_item_history",
        "ix_inventory_item_history_company_date",
        ("company_id", "snapshot_date"),
        False,
    ),
    (
        "marketplace_sales_records",
        "ix_mp_records_company_period",
        ("company_id", "ano", "mes"),
        False,
    ),
    (
        "marketplace_sales_records",
        "ix_mp_records_company_order",
        ("company_id", "order_id"),
        False,
    ),
    (
        "sales",
        "ix_sales_company_issue_date_id",
        ("company_id", "issue_date", "id"),
        False,
    ),
)

DUPLICATE_INDEXES: tuple[tuple[str, str], ...] = (
    ("financial_patrimonio_states", "ix_financial_patrimonio_states_company_id"),
    ("refunds", "ix_refunds_id"),
)

LEGACY_TABLES: tuple[str, ...] = ("role_permissions", "roles")

V_SKU_MASTER_SQL = """
CREATE OR REPLACE VIEW v_sku_master AS
SELECT
    COALESCE(i.company_id, p.company_id) AS company_id,
    i.material_id,
    COALESCE(NULLIF(btrim(i.sku), ''), NULLIF(btrim(p.product_sku), '')) AS sku,
    COALESCE(NULLIF(btrim(p.display_name), ''), i.product_name) AS product_name,
    i.barcode,
    COALESCE(i.quantity, 0) AS stock_quantity,
    COALESCE(i.reserved, 0) AS stock_reserved,
    COALESCE(p.cost_price, i.cost_price, 0) AS effective_cost,
    p.tax_credit AS tax_credit_percent,
    p.weight_kg,
    p.height_cm,
    p.width_cm,
    p.length_cm,
    p.image_url AS photo_url,
    p.ml_product_id,
    p.tiktok_product_id,
    COALESCE(p.is_hidden, false) AS is_hidden,
    COALESCE(p.is_virtual_kit, false) AS is_virtual_kit,
    i.synced_at AS inventory_synced_at,
    p.updated_at AS profile_updated_at
FROM inventory i
FULL OUTER JOIN product_profiles p
  ON p.company_id = i.company_id
 AND btrim(p.product_sku) = btrim(i.sku)
"""

V_SKU_DAILY_SALES_SQL = """
CREATE OR REPLACE VIEW v_sku_daily_sales AS
SELECT
    s.company_id,
    s.issue_date,
    btrim(s.channel) AS channel,
    COALESCE(NULLIF(btrim(i.sku), ''), NULLIF(btrim(si.code), '')) AS sku,
    btrim(si.code) AS item_code,
    COUNT(DISTINCT s.id) AS orders_count,
    SUM(si.quantity) AS items_sold,
    SUM(si.price * si.quantity) AS gross_items_revenue,
    SUM(si.cost * si.quantity) AS total_cmv,
    SUM(COALESCE(si.real_commission, 0)) AS total_real_commission
FROM sales s
JOIN sale_items si
  ON si.sale_id = s.id
 AND si.company_id = s.company_id
LEFT JOIN inventory i
  ON i.company_id = s.company_id
 AND (btrim(i.sku) = btrim(si.code) OR i.material_id::text = btrim(si.code))
WHERE UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%CANCEL%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%REFUND%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%REEMBOLS%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%RETURN%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%DEVOLV%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%ESTORN%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT IN ('NOTFOUND', 'TO_CONFIRM')
GROUP BY 1, 2, 3, 4, 5
"""


def _table_names(bind: sa.engine.Connection) -> set[str]:
    return set(sa.inspect(bind).get_table_names())


def _column_names(bind: sa.engine.Connection, table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(bind).get_columns(table)}


def _index_names(bind: sa.engine.Connection, table: str) -> set[str]:
    return {index["name"] for index in sa.inspect(bind).get_indexes(table)}


def _ensure_romaneio_cancellation_reason(bind: sa.engine.Connection) -> None:
    if "romaneio_items" not in _table_names(bind):
        return
    if "cancellation_reason" in _column_names(bind, "romaneio_items"):
        return
    op.add_column(
        "romaneio_items",
        sa.Column("cancellation_reason", sa.String(), nullable=True),
    )


def _drop_legacy_rbac(bind: sa.engine.Connection) -> None:
    tables = _table_names(bind)
    if "user" in tables and "role_id" in _column_names(bind, "user"):
        op.drop_column("user", "role_id")
    for table_name in LEGACY_TABLES:
        if table_name in tables:
            op.drop_table(table_name)


def _drop_duplicate_indexes(bind: sa.engine.Connection) -> None:
    tables = _table_names(bind)
    for table_name, index_name in DUPLICATE_INDEXES:
        if table_name not in tables:
            continue
        if index_name in _index_names(bind, table_name):
            op.drop_index(index_name, table_name=table_name)


def _create_composite_indexes(bind: sa.engine.Connection) -> None:
    dialect = bind.dialect.name
    tables = _table_names(bind)
    for table_name, index_name, columns, postgres_only in COMPOSITE_INDEXES:
        if postgres_only and dialect != "postgresql":
            continue
        if table_name not in tables:
            continue
        if not set(columns) <= _column_names(bind, table_name):
            continue
        if index_name in _index_names(bind, table_name):
            continue
        op.create_index(
            index_name,
            table_name,
            list(columns),
            unique=False,
            if_not_exists=True,
        )


def _create_views(bind: sa.engine.Connection) -> None:
    if bind.dialect.name != "postgresql":
        return
    tables = _table_names(bind)
    if {"product_profiles", "inventory"} <= tables:
        op.execute(sa.text(V_SKU_MASTER_SQL))
    if {"sale_items", "sales"} <= tables:
        op.execute(sa.text(V_SKU_DAILY_SALES_SQL))


def upgrade() -> None:
    bind = op.get_bind()
    _ensure_romaneio_cancellation_reason(bind)
    _drop_legacy_rbac(bind)
    _drop_duplicate_indexes(bind)
    _create_composite_indexes(bind)
    _create_views(bind)


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute(sa.text("DROP VIEW IF EXISTS v_sku_daily_sales"))
        op.execute(sa.text("DROP VIEW IF EXISTS v_sku_master"))

    tables = _table_names(bind)
    for table_name, index_name, _columns, postgres_only in reversed(COMPOSITE_INDEXES):
        if postgres_only and bind.dialect.name != "postgresql":
            continue
        if table_name not in tables:
            continue
        if index_name in _index_names(bind, table_name):
            op.drop_index(index_name, table_name=table_name)
