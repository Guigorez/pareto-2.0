"""Convert persisted monetary float columns to exact Numeric(14, 2) / Numeric(14, 4).

Revision ID: 20261120170000
Revises: 20261120150000
"""

from alembic import op
import sqlalchemy as sa


revision = "20261120170000"
down_revision = "20261120150000"
branch_labels = None
depends_on = None


# (table_name, column_name, scale, nullable)
_MONETARY_COLUMNS: list[tuple[str, str, int, bool]] = [
    # sales module
    ("sales", "total_value", 2, False),
    ("sales", "total_cost", 2, False),
    ("sales", "freight_value", 2, False),
    ("sales", "difal_amount", 2, True),
    ("sales", "real_freight", 2, True),
    ("sales", "real_ads_cost", 2, True),
    ("sale_items", "price", 2, False),
    ("sale_items", "cost", 4, False),
    ("sale_items", "real_commission", 2, True),
    ("daily_summary", "total_revenue", 2, False),
    ("daily_summary", "total_cmv", 2, False),
    ("daily_summary", "total_difal", 2, False),
    ("daily_summary", "avg_ticket", 2, False),
    ("smart_goals", "target_revenue", 2, False),
    ("ad_spend", "budget", 2, False),
    ("ad_spend", "spent", 2, False),
    ("ad_spend", "revenue", 2, False),
    ("ads_plans", "budget_amount", 2, False),
    ("ads_daily_snapshots", "budget_amount", 2, False),
    ("ads_daily_snapshots", "spent_amount", 2, False),
    ("ads_daily_snapshots", "gross_revenue", 2, False),
    ("ads_daily_snapshots", "valid_revenue", 2, False),
    ("ads_daily_snapshots", "cancelled_revenue", 2, False),
    ("ads_allocation_audit", "allocated_ads_cost", 2, False),
    ("ads_allocation_audit", "source_spent", 2, False),
    ("sop_targets", "target_price", 2, False),
    # inventory module
    ("inventory", "cost_price", 4, False),
    ("inventory_history", "total_value_cost", 2, False),
    ("inventory_item_history", "cost_price", 4, False),
    ("product_profiles", "storage_cost_m2", 2, True),
    ("product_profiles", "tax_credit", 4, False),
    ("product_profiles", "cost_price", 4, True),
    # refunds module
    ("refunds", "amount", 2, False),
    # forecasting module
    ("forecast_decisions", "cost_price", 4, True),
    ("forecast_decisions", "estimated_order_value", 2, True),
    ("forecast_alerts", "financial_impact", 2, False),
    ("forecast_alerts", "revenue_at_risk", 2, False),
    ("forecast_alerts", "margin_at_risk", 2, True),
    ("forecast_alerts", "capital_at_risk", 2, False),
    # mercado_livre module
    ("mercado_livre_orders", "total_amount", 2, False),
    ("mercado_livre_orders", "total_shipping_cost", 2, False),
    ("mercado_livre_orders", "buyer_shipping_cost", 2, False),
    ("mercado_livre_order_items", "unit_price", 2, False),
    ("mercado_livre_order_items", "full_unit_price", 2, False),
    ("mercado_livre_order_items", "sale_fee", 2, False),
    # purchase module
    ("purchase_siscomex_tax", "value", 2, False),
    ("purchase_import_operation", "extra_cost", 2, False),
    ("purchase_import_operation", "freight_value", 2, False),
    ("purchase_import_operation", "insurance_value", 2, False),
    ("purchase_import_operation", "thc_value", 2, False),
    ("purchase_import_operation", "siscomex_value", 2, False),
    ("purchase_import_operation", "freight_agent_fee", 2, False),
    ("purchase_import_operation", "merchant_marine_tax", 2, False),
    ("purchase_import_operation", "storage_fee", 2, False),
    ("purchase_import_operation", "li_licensing_fee", 2, False),
    ("purchase_import_operation", "li_emission_fee", 2, False),
    ("purchase_import_operation", "pro_employment_fund", 2, False),
    ("purchase_import_operation", "customs_broker_fee", 2, False),
    ("purchase_import_operation", "other_customs_expenses", 2, False),
    ("purchase_import_operation", "national_transport_cost", 2, False),
    ("purchase_import_operation", "lisa_reception_fee", 2, False),
    ("purchase_import_operation", "inspection_fee", 2, False),
    ("purchase_import_operation", "advisory_fee", 2, False),
    ("purchase_import_operation", "prejuizo_estimado", 2, False),
    ("purchase_import_operation", "approved_total_fob", 2, True),
    ("purchase_import_operation", "approved_total_cif", 2, True),
    ("purchase_import_operation", "approved_total_landed_cost", 2, True),
    ("purchase_order", "total_products_value", 2, False),
    ("purchase_order", "total_freight", 2, False),
    ("purchase_order", "total_insurance", 2, False),
    ("purchase_order", "total_cif", 2, False),
    ("purchase_order", "total_ii", 2, False),
    ("purchase_order", "total_ipi", 2, False),
    ("purchase_order", "total_pis", 2, False),
    ("purchase_order", "total_cofins", 2, False),
    ("purchase_order", "total_siscomex", 2, False),
    ("purchase_order", "total_di_taxes", 2, False),
    ("purchase_order", "total_handling", 2, False),
    ("purchase_order", "total_import_cost", 2, False),
    ("purchase_order", "final_total_cost", 2, False),
    ("purchase_item", "products_value_brl", 2, False),
    ("purchase_item", "unit_exw", 4, False),
    ("purchase_item", "unit_fob", 4, False),
    ("purchase_item", "total_exw", 2, False),
    ("purchase_item", "total_fob", 2, False),
    ("purchase_item", "fob_30_percent", 2, False),
    ("purchase_item", "fob_70_percent", 2, False),
    ("purchase_item", "payment_exw", 2, False),
    ("purchase_item", "payment_est", 2, False),
    ("purchase_item", "payment_100_usd", 2, False),
    ("purchase_item", "total_payment", 2, False),
    ("purchase_item", "freight_cost", 2, False),
    ("purchase_item", "freight_di", 2, False),
    ("purchase_item", "thc_cost", 2, False),
    ("purchase_item", "insurance_cost", 2, False),
    ("purchase_item", "insurance_di", 2, False),
    ("purchase_item", "customs_value", 2, False),
    ("purchase_item", "ii_value", 2, False),
    ("purchase_item", "ipi_value", 2, False),
    ("purchase_item", "pis_value", 2, False),
    ("purchase_item", "cofins_value", 2, False),
    ("purchase_item", "siscomex_value", 2, False),
    ("purchase_item", "di_taxes_value", 2, False),
    ("purchase_item", "icms_value", 2, False),
    ("purchase_item", "handling_cost", 2, False),
    ("purchase_item", "enter_invoice", 2, False),
    ("purchase_item", "coaching_cost", 2, False),
    ("purchase_item", "total_import_cost", 2, False),
    ("purchase_item", "inland_cost", 2, False),
    ("purchase_item", "fca_cost", 2, False),
    ("purchase_item", "extra_cost", 2, False),
    ("purchase_item", "total_extra_cost", 2, False),
    ("purchase_item", "real_total_import_cost", 2, False),
    ("purchase_item", "final_total_cost", 2, False),
    ("purchase_item", "unit_import_cost", 4, False),
    ("purchase_item", "unit_final_cost", 4, False),
    ("purchase_item", "sale_price", 2, False),
    ("purchase_item", "market_price_comp", 2, False),
    ("purchase_item", "our_price", 2, False),
    ("purchase_item", "difal_venda_cost", 2, False),
    ("purchase_item", "icms_venda_cost", 2, False),
    ("purchase_item", "pis_cofins_venda_cost", 2, False),
    ("purchase_item", "shopee_cost", 2, False),
    ("purchase_item", "shopee_fixed_cost", 2, False),
    ("purchase_item", "shopee_coupon_cost", 2, False),
    ("purchase_item", "other_sales_cost", 2, False),
    ("purchase_item", "margin_contribution", 2, False),
    ("purchase_item", "icms_acre_cost", 2, False),
    ("purchase_item", "pis_cofins_acre_cost", 2, False),
    ("purchase_item", "pis_cofins_shopee_cost", 2, False),
    ("purchase_item", "inland_freight_cost", 2, False),
    ("purchase_item", "ipi_acre_cost", 2, False),
    ("purchase_item", "margin_net", 2, False),
    ("purchase_item", "difal_cost", 2, False),
    ("purchase_item", "margin_no_difal", 2, False),
    ("purchase_item", "unit_import_cost_cbm", 4, False),
    ("purchase_item", "recup_impostos_cbm", 2, False),
    ("purchase_item_variant", "fob_unit_price", 4, False),
    ("purchase_item_variant", "selling_price", 2, False),
    ("purchase_item_variant", "unit_import_cost", 4, False),
    ("purchase_item_variant", "unit_final_cost", 4, False),
    ("purchase_item_variant", "margin_contribution", 2, False),
    ("purchase_item_variant", "margin_net", 2, False),
    ("purchase_item_variant", "margin_no_difal", 2, False),
    ("purchase_definitive_cost", "ii_value", 2, False),
    ("purchase_definitive_cost", "ipi_value", 2, False),
    ("purchase_definitive_cost", "pis_value", 2, False),
    ("purchase_definitive_cost", "cofins_value", 2, False),
    ("purchase_definitive_cost", "siscomex_value", 2, False),
    ("purchase_definitive_cost", "icms_value", 2, False),
    ("purchase_definitive_cost", "afrmm_value", 2, False),
    ("purchase_definitive_cost", "armazenagem_dtc", 2, False),
    ("purchase_definitive_cost", "armazenagem_clif", 2, False),
    ("purchase_definitive_cost", "transporte_dtc", 2, False),
    ("purchase_definitive_cost", "scanner_ioa", 2, False),
    ("purchase_definitive_cost", "honorarios_despacho", 2, False),
    ("purchase_definitive_cost", "emissao_li", 2, False),
    ("purchase_definitive_cost", "taxa_li", 2, False),
    ("purchase_definitive_cost", "sda_value", 2, False),
    ("purchase_definitive_cost", "transporte_value", 2, False),
    ("purchase_definitive_cost", "tarifas_bancarias", 2, False),
    ("purchase_definitive_cost", "inmetro_value", 2, False),
    ("purchase_definitive_cost", "recebimento_lisa", 2, False),
    ("purchase_definitive_cost", "inspecao_qima", 2, False),
    ("purchase_definitive_cost", "produtos_pi", 2, False),
    ("purchase_definitive_cost", "produtos_mold", 2, False),
    ("purchase_definitive_cost", "frete_gnh_value", 2, False),
]


def _group_by_table() -> dict[str, list[tuple[str, int, bool]]]:
    grouped: dict[str, list[tuple[str, int, bool]]] = {}
    for table_name, col_name, scale, nullable in _MONETARY_COLUMNS:
        grouped.setdefault(table_name, []).append((col_name, scale, nullable))
    return grouped


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    is_postgres = bind.dialect.name == "postgresql"

    for table_name, columns in _group_by_table().items():
        if not inspector.has_table(table_name):
            continue
        existing_cols = {c["name"] for c in inspector.get_columns(table_name)}
        with op.batch_alter_table(table_name) as batch_op:
            for col_name, scale, nullable in columns:
                if col_name not in existing_cols:
                    continue
                kwargs = {}
                if is_postgres:
                    kwargs["postgresql_using"] = f"ROUND({col_name}::numeric, {scale})"
                batch_op.alter_column(
                    col_name,
                    existing_type=sa.Float(),
                    type_=sa.Numeric(14, scale),
                    existing_nullable=nullable,
                    **kwargs,
                )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    is_postgres = bind.dialect.name == "postgresql"

    for table_name, columns in reversed(list(_group_by_table().items())):
        if not inspector.has_table(table_name):
            continue
        existing_cols = {c["name"] for c in inspector.get_columns(table_name)}
        with op.batch_alter_table(table_name) as batch_op:
            for col_name, scale, nullable in columns:
                if col_name not in existing_cols:
                    continue
                kwargs = {}
                if is_postgres:
                    kwargs["postgresql_using"] = f"{col_name}::double precision"
                batch_op.alter_column(
                    col_name,
                    existing_type=sa.Numeric(14, scale),
                    type_=sa.Float(),
                    existing_nullable=nullable,
                    **kwargs,
                )
