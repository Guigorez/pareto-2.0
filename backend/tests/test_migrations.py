"""Regression tests for migration bootstrap and Alembic URL handling."""

from __future__ import annotations

import os
import sqlite3
import subprocess
import sys
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parents[1]
ALEMBIC_HEAD = "20261221190000"


def test_migrate_bootstraps_empty_sqlite_database(tmp_path: Path) -> None:
    database_file = tmp_path / "fresh-migrations.db"
    environment = os.environ.copy()
    environment.update(
        {
            "ENV": "test",
            "SECRET_KEY": "migration-regression-test",
            "DATABASE_URL": f"sqlite+aiosqlite:///{database_file}",
        }
    )

    result = subprocess.run(
        [sys.executable, "scripts/migrate.py"],
        cwd=BACKEND_DIR,
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode == 0, result.stderr or result.stdout

    with sqlite3.connect(database_file) as connection:
        version = connection.execute("SELECT version_num FROM alembic_version").fetchone()
        # An empty database is bootstrapped from SQLModel metadata and stamped,
        # so no revision is replayed on this path. The Aurora schema is covered
        # by the upgrade path below and by test_aurora_schema_migrations.py.
        assert version == (ALEMBIC_HEAD,)
        unique_indexes = {
            row[1]
            for row in connection.execute("PRAGMA index_list('sale_items')").fetchall()
        }
        assert "uq_sale_items_sale_code" in unique_indexes
        sales_indexes = {
            row[1]
            for row in connection.execute("PRAGMA index_list('sales')").fetchall()
        }
        assert "ix_sales_company_issue_date" in sales_indexes
        tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            ).fetchall()
        }
        assert {
            "audit_events",
            "mcp_write_operations",
            "ads_import_batches",
            "ads_import_contributions",
            "daily_plans",
            "daily_plan_items",
            "focus_sessions",
            "task_activity",
            "task_assignees",
            "task_boards",
            "task_tags",
            "task_focus_plans",
            "task_approval_requests",
            "task_approval_decisions",
            "task_checklist_items",
            "task_dependencies",
            "task_checklist_templates",
            "task_checklist_template_items",
            "microsoft_integrations",
            "dre_period_closings",
            "task_resource_links",
        } <= tables
        assert {
            "forecast_runs",
            "forecast_points",
            "forecast_metrics",
            "forecast_decisions",
            "forecast_alerts",
        } <= tables
        assert "guilhermina_reports" not in tables
        assert "nala_reports" not in tables
        forecast_decision_columns = {
            row[1]
            for row in connection.execute(
                "PRAGMA table_info('forecast_decisions')"
            ).fetchall()
        }
        assert {
            "purchase_operation_id",
            "purchase_idempotency_key",
            "metadata_json",
        } <= forecast_decision_columns
        forecast_alert_columns = {
            row[1]
            for row in connection.execute(
                "PRAGMA table_info('forecast_alerts')"
            ).fetchall()
        }
        assert {
            "revenue_at_risk",
            "margin_at_risk",
            "capital_at_risk",
            "price_source",
            "data_confidence",
        } <= forecast_alert_columns
        task_columns = {
            row[1]
            for row in connection.execute("PRAGMA table_info('tasks')").fetchall()
        }
        assert "board_id" in task_columns
        assert "responsibility_id" in task_columns
        membership_columns = {
            row[1]
            for row in connection.execute(
                "PRAGMA table_info('organization_team_memberships')"
            ).fetchall()
        }
        assert "authority_level" in membership_columns
        assert {
            "approval_state",
            "approval_requested_by",
            "approval_requested_at",
            "approval_decided_by",
            "approval_decided_at",
            "approval_reason",
        } <= task_columns
        assert {
            "version",
            "archived_at",
            "archived_by",
            "archive_reason",
            "blocked_from_status",
            "blocked_at",
            "blocked_by",
            "blocked_reason",
            "requires_evidence",
            "waiting_third_party_since",
            "waiting_third_party_entity",
            "evidence_protocol",
        } <= task_columns
        operation_columns = {
            row[1]
            for row in connection.execute("PRAGMA table_info('purchase_import_operation')").fetchall()
        }
        assert {
            "approval_status",
            "submitted_by",
            "reviewed_by",
            "review_decision",
            "approved_total_fob",
            "approved_total_landed_cost",
        } <= operation_columns
        purchase_item_columns = {
            row[1]
            for row in connection.execute("PRAGMA table_info('purchase_item')").fetchall()
        }
        assert "channel_metrics" in purchase_item_columns


def test_migrate_upgrades_a_database_at_the_previous_head(tmp_path: Path) -> None:
    database_file = tmp_path / "previous-head.db"
    environment = os.environ.copy()
    environment.update(
        {
            "ENV": "test",
            "SECRET_KEY": "migration-regression-test",
            "DATABASE_URL": f"sqlite+aiosqlite:///{database_file}",
        }
    )
    database_url = database_file.as_posix()
    setup_code = (
        "from sqlalchemy import create_engine, text; "
        "from sqlmodel import SQLModel; "
        "from app.core.database import register_sqlmodel_metadata; "
        "register_sqlmodel_metadata(); "
        f"engine=create_engine('sqlite:///{database_url}'); "
        "SQLModel.metadata.create_all(engine); "
        "connection=engine.connect(); "
        "connection.execute(text('DROP TABLE IF EXISTS task_assignees')); "
        "connection.execute(text('DROP TABLE IF EXISTS task_activity')); "
        "connection.execute(text('DROP TABLE IF EXISTS focus_sessions')); "
        "connection.execute(text('DROP TABLE IF EXISTS daily_plan_items')); "
        "connection.execute(text('DROP TABLE IF EXISTS daily_plans')); "
        "connection.execute(text('DROP TABLE IF EXISTS task_focus_plans')); "
        "connection.execute(text('DROP TABLE IF EXISTS mcp_write_operations')); "
        "connection.execute(text('CREATE TABLE alembic_version "
        "(version_num VARCHAR(32) NOT NULL)')); "
        "connection.execute(text('DROP INDEX IF EXISTS ix_sales_company_issue_date')); "
        "connection.execute(text('DROP INDEX IF EXISTS ix_sale_items_company_sale_id')); "
        "connection.execute(text('DROP INDEX IF EXISTS ix_ad_spend_company_spend_date')); "
        "connection.execute(text('DROP INDEX IF EXISTS ix_ads_group_items_company_sku')); "
        "connection.execute(text('DROP INDEX IF EXISTS ix_inventory_company_sku')); "
        "connection.execute(text('DROP INDEX IF EXISTS ix_purchase_order_company_operation')); "
        "connection.execute(text('DROP INDEX IF EXISTS ix_purchase_item_company_order')); "
        "connection.execute(text('DROP INDEX IF EXISTS ix_purchase_item_company_sku')); "
        "connection.execute(text('INSERT INTO alembic_version "
        "(version_num) VALUES (:version)'), "
        " {'version': '6b7c8d9e0f12'}); "
        "connection.commit(); connection.close(); engine.dispose()"
    )

    setup_result = subprocess.run(
        [sys.executable, "-c", setup_code],
        cwd=BACKEND_DIR,
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )
    assert setup_result.returncode == 0, setup_result.stderr or setup_result.stdout

    result = subprocess.run(
        [sys.executable, "scripts/migrate.py"],
        cwd=BACKEND_DIR,
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode == 0, result.stderr or result.stdout
    with sqlite3.connect(database_file) as connection:
        version = connection.execute("SELECT version_num FROM alembic_version").fetchone()
        assert version == (ALEMBIC_HEAD,)
        assert connection.execute("PRAGMA table_info('mcp_write_operations')").fetchall()
        sales_indexes = {
            row[1]
            for row in connection.execute("PRAGMA index_list('sales')").fetchall()
        }
        assert "ix_sales_company_issue_date" in sales_indexes
        # The upgrade path, unlike the empty-database bootstrap, executes
        # revision 20261214120000 and therefore provisions the Aurora schema.
        tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            ).fetchall()
        }
        assert {
            "aurora_channels",
            "aurora_messages",
            "aurora_docs",
            "aurora_tasks",
            "aurora_events",
            "aurora_chart_snapshots",
            "aurora_decisions",
            "aurora_automations",
            "aurora_saved_number_alerts",
        } <= tables
        message_indexes = {
            row[1]
            for row in connection.execute(
                "PRAGMA index_list('aurora_messages')"
            ).fetchall()
        }
        assert {
            "aurora_messages_channel_idx",
            "aurora_messages_thread_idx",
            "aurora_messages_pinned_idx",
        } <= message_indexes
        message_columns = {
            row[1]
            for row in connection.execute(
                "PRAGMA table_info('aurora_messages')"
            ).fetchall()
        }
        assert {
            "company_id",
            "channel_id",
            "parent_id",
            "reactions_json",
            "pinned",
            "linked_entity_type",
            "linked_entity_id",
        } <= message_columns
        message_foreign_keys = {
            row[2]
            for row in connection.execute(
                "PRAGMA foreign_key_list('aurora_messages')"
            ).fetchall()
        }
        assert "aurora_channels" in message_foreign_keys
