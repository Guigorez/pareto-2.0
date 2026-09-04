"""Create the forecasting persistence tables and purchase idempotency fields.

Revision ID: 20260903150000
Revises: 20260903130000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260903150000"
down_revision: Union[str, Sequence[str], None] = "20260903130000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _table_names() -> set[str]:
    return set(sa.inspect(op.get_bind()).get_table_names())


def _columns(table_name: str) -> set[str]:
    return {
        column["name"]
        for column in sa.inspect(op.get_bind()).get_columns(table_name)
    }


def _indexes(table_name: str) -> set[str]:
    return {
        index["name"]
        for index in sa.inspect(op.get_bind()).get_indexes(table_name)
        if index.get("name")
    }


def _ensure_index(
    name: str,
    table_name: str,
    columns: list[str],
    *,
    unique: bool = False,
) -> None:
    if name not in _indexes(table_name):
        op.create_index(name, table_name, columns, unique=unique)


def upgrade() -> None:
    tables = _table_names()

    if "forecast_runs" not in tables:
        op.create_table(
            "forecast_runs",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("series_id", sa.String(length=255), nullable=False),
            sa.Column("provider", sa.String(length=128), nullable=False),
            sa.Column("model_version", sa.String(length=128), nullable=False),
            sa.Column("frequency", sa.String(length=8), nullable=False),
            sa.Column("horizon", sa.Integer(), nullable=False),
            sa.Column("start_date", sa.Date(), nullable=False),
            sa.Column("end_date", sa.Date(), nullable=False),
            sa.Column("seasonal_period", sa.Integer(), nullable=True),
            sa.Column("status", sa.String(length=32), nullable=False),
            sa.Column("execution_time_ms", sa.Float(), nullable=True),
            sa.Column("metadata_json", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    tables = _table_names()
    if "forecast_points" not in tables:
        op.create_table(
            "forecast_points",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("run_id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("series_id", sa.String(length=255), nullable=False),
            sa.Column("period_index", sa.Integer(), nullable=False),
            sa.Column("period_date", sa.Date(), nullable=False),
            sa.Column("point_forecast", sa.Float(), nullable=False),
            sa.Column("p10", sa.Float(), nullable=True),
            sa.Column("p50", sa.Float(), nullable=True),
            sa.Column("p90", sa.Float(), nullable=True),
            sa.Column("actual_value", sa.Float(), nullable=True),
            sa.ForeignKeyConstraint(["run_id"], ["forecast_runs.id"]),
        )

    tables = _table_names()
    if "forecast_metrics" not in tables:
        op.create_table(
            "forecast_metrics",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("run_id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("metric_name", sa.String(length=128), nullable=False),
            sa.Column("metric_value", sa.Float(), nullable=False),
            sa.Column("fold_count", sa.Integer(), nullable=True),
            sa.ForeignKeyConstraint(["run_id"], ["forecast_runs.id"]),
        )

    tables = _table_names()
    if "forecast_decisions" not in tables:
        op.create_table(
            "forecast_decisions",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("run_id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("series_id", sa.String(length=255), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False),
            sa.Column("current_stock", sa.Float(), nullable=False),
            sa.Column("stock_position", sa.Float(), nullable=False),
            sa.Column("expected_demand", sa.Float(), nullable=False),
            sa.Column("service_level_demand", sa.Float(), nullable=False),
            sa.Column("safety_stock", sa.Float(), nullable=False),
            sa.Column("suggested_quantity", sa.Float(), nullable=False),
            sa.Column("modified_quantity", sa.Float(), nullable=True),
            sa.Column("stockout_probability", sa.Float(), nullable=False),
            sa.Column("likely_stockout_period", sa.Integer(), nullable=True),
            sa.Column("likely_stockout_date", sa.Date(), nullable=True),
            sa.Column("reorder_point", sa.Float(), nullable=True),
            sa.Column("target_stock", sa.Float(), nullable=True),
            sa.Column("economic_order_quantity", sa.Float(), nullable=True),
            sa.Column("cost_price", sa.Float(), nullable=True),
            sa.Column("estimated_order_value", sa.Float(), nullable=True),
            sa.Column("supplier_id", sa.String(length=255), nullable=True),
            sa.Column("supplier_name", sa.String(length=255), nullable=True),
            sa.Column("requires_approval", sa.Boolean(), nullable=False),
            sa.Column("reviewed_by", sa.String(length=255), nullable=True),
            sa.Column("reviewed_at", sa.DateTime(), nullable=True),
            sa.Column("review_decision", sa.String(length=32), nullable=True),
            sa.Column("review_notes", sa.Text(), nullable=True),
            sa.Column("purchase_operation_id", sa.Integer(), nullable=True),
            sa.Column("purchase_idempotency_key", sa.String(length=128), nullable=True),
            sa.Column("metadata_json", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["run_id"], ["forecast_runs.id"]),
        )
    else:
        decision_columns = _columns("forecast_decisions")
        if "purchase_operation_id" not in decision_columns:
            op.add_column(
                "forecast_decisions",
                sa.Column("purchase_operation_id", sa.Integer(), nullable=True),
            )
        if "purchase_idempotency_key" not in decision_columns:
            op.add_column(
                "forecast_decisions",
                sa.Column(
                    "purchase_idempotency_key",
                    sa.String(length=128),
                    nullable=True,
                ),
            )
        if "metadata_json" not in decision_columns:
            op.add_column(
                "forecast_decisions",
                sa.Column("metadata_json", sa.Text(), nullable=True),
            )

    tables = _table_names()
    if "forecast_alerts" not in tables:
        op.create_table(
            "forecast_alerts",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("sku", sa.String(length=64), nullable=False),
            sa.Column("product_name", sa.String(length=255), nullable=False),
            sa.Column("alert_type", sa.String(length=32), nullable=False),
            sa.Column("severity", sa.String(length=16), nullable=False),
            sa.Column("current_stock", sa.Float(), nullable=False),
            sa.Column("inbound_stock", sa.Float(), nullable=False),
            sa.Column("projected_weekly_demand", sa.Float(), nullable=False),
            sa.Column("coverage_days", sa.Float(), nullable=False),
            sa.Column("lead_time_days", sa.Integer(), nullable=False),
            sa.Column("stockout_date", sa.Date(), nullable=True),
            sa.Column("financial_impact", sa.Float(), nullable=False),
            sa.Column("revenue_at_risk", sa.Float(), nullable=False),
            sa.Column("margin_at_risk", sa.Float(), nullable=True),
            sa.Column("capital_at_risk", sa.Float(), nullable=False),
            sa.Column("price_source", sa.String(length=64), nullable=True),
            sa.Column("data_confidence", sa.String(length=16), nullable=True),
            sa.Column("suggested_action", sa.Text(), nullable=False),
            sa.Column("status", sa.String(length=16), nullable=False),
            sa.Column("acknowledged_by", sa.String(length=255), nullable=True),
            sa.Column("acknowledged_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )
    else:
        alert_columns = _columns("forecast_alerts")
        for name, column in (
            (
                "revenue_at_risk",
                sa.Column(
                    "revenue_at_risk",
                    sa.Float(),
                    nullable=False,
                    server_default="0",
                ),
            ),
            ("margin_at_risk", sa.Column("margin_at_risk", sa.Float(), nullable=True)),
            (
                "capital_at_risk",
                sa.Column(
                    "capital_at_risk",
                    sa.Float(),
                    nullable=False,
                    server_default="0",
                ),
            ),
            ("price_source", sa.Column("price_source", sa.String(length=64), nullable=True)),
            (
                "data_confidence",
                sa.Column("data_confidence", sa.String(length=16), nullable=True),
            ),
        ):
            if name not in alert_columns:
                op.add_column("forecast_alerts", column)

    _ensure_index(
        "ix_forecast_runs_company_series",
        "forecast_runs",
        ["company_id", "series_id"],
    )
    _ensure_index(
        "ix_forecast_runs_company_created",
        "forecast_runs",
        ["company_id", "created_at"],
    )
    _ensure_index("ix_forecast_runs_company_id", "forecast_runs", ["company_id"])
    _ensure_index("ix_forecast_runs_series_id", "forecast_runs", ["series_id"])
    _ensure_index("ix_forecast_runs_created_at", "forecast_runs", ["created_at"])

    _ensure_index(
        "ix_forecast_points_run_period",
        "forecast_points",
        ["run_id", "period_index"],
    )
    _ensure_index(
        "ix_forecast_points_company_date",
        "forecast_points",
        ["company_id", "period_date"],
    )
    _ensure_index("ix_forecast_points_run_id", "forecast_points", ["run_id"])
    _ensure_index("ix_forecast_points_company_id", "forecast_points", ["company_id"])
    _ensure_index("ix_forecast_points_series_id", "forecast_points", ["series_id"])

    _ensure_index("ix_forecast_metrics_run_id", "forecast_metrics", ["run_id"])
    _ensure_index(
        "ix_forecast_metrics_company_id", "forecast_metrics", ["company_id"]
    )

    _ensure_index(
        "ix_forecast_decisions_company_series",
        "forecast_decisions",
        ["company_id", "series_id"],
    )
    _ensure_index("ix_forecast_decisions_run_id", "forecast_decisions", ["run_id"])
    _ensure_index(
        "ix_forecast_decisions_company_id", "forecast_decisions", ["company_id"]
    )
    _ensure_index(
        "ix_forecast_decisions_series_id", "forecast_decisions", ["series_id"]
    )
    _ensure_index(
        "ix_forecast_decisions_purchase_operation",
        "forecast_decisions",
        ["purchase_operation_id"],
    )
    _ensure_index(
        "uq_forecast_decisions_company_idempotency",
        "forecast_decisions",
        ["company_id", "purchase_idempotency_key"],
        unique=True,
    )

    _ensure_index(
        "ix_forecast_alerts_company_status",
        "forecast_alerts",
        ["company_id", "status"],
    )
    _ensure_index(
        "ix_forecast_alerts_company_severity",
        "forecast_alerts",
        ["company_id", "severity"],
    )
    _ensure_index("ix_forecast_alerts_company_sku", "forecast_alerts", ["company_id", "sku"])
    _ensure_index("ix_forecast_alerts_company_id", "forecast_alerts", ["company_id"])
    _ensure_index("ix_forecast_alerts_sku", "forecast_alerts", ["sku"])
    _ensure_index("ix_forecast_alerts_alert_type", "forecast_alerts", ["alert_type"])
    _ensure_index("ix_forecast_alerts_severity", "forecast_alerts", ["severity"])
    _ensure_index("ix_forecast_alerts_status", "forecast_alerts", ["status"])
    _ensure_index("ix_forecast_alerts_created_at", "forecast_alerts", ["created_at"])


def downgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if "forecast_decisions" in tables:
        indexes = _indexes("forecast_decisions")
        if "uq_forecast_decisions_company_idempotency" in indexes:
            op.drop_index(
                "uq_forecast_decisions_company_idempotency",
                table_name="forecast_decisions",
            )
        if "ix_forecast_decisions_purchase_operation" in indexes:
            op.drop_index(
                "ix_forecast_decisions_purchase_operation",
                table_name="forecast_decisions",
            )
        columns = _columns("forecast_decisions")
        if "metadata_json" in columns:
            op.drop_column("forecast_decisions", "metadata_json")
        if "purchase_idempotency_key" in columns:
            op.drop_column("forecast_decisions", "purchase_idempotency_key")
        if "purchase_operation_id" in columns:
            op.drop_column("forecast_decisions", "purchase_operation_id")

    for table_name in (
        "forecast_alerts",
        "forecast_decisions",
        "forecast_metrics",
        "forecast_points",
        "forecast_runs",
    ):
        if table_name in tables:
            op.drop_table(table_name)
