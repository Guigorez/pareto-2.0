"""Executable architectural and security invariants replacing prose-only docs."""

from __future__ import annotations

from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory

from app.core.sync_engine import _build_sales_query

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def test_alembic_has_single_linear_head() -> None:
    cfg = Config(str(BACKEND_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    script = ScriptDirectory.from_config(cfg)
    heads = script.get_heads()
    assert len(heads) == 1, f"Expected single linear Alembic head, found: {heads}"


def test_sales_reconciliation_excludes_all_terminal_status_families() -> None:
    query = _build_sales_query("2026-08-01", "2026-09-02", include_cancellations=True)
    for token in ("'CANCELLED'", "'REFUNDED'", "'RETURNED'", "%REEMBOLS%", "%DEVOLV%", "%ESTORN%"):
        assert token in query, f"Missing terminal status rule {token} in sales sync query"
