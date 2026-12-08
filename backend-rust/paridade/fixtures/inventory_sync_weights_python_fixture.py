"""Opt-in synthetic ERP source for the inventory weight HTTP parity runner."""
from __future__ import annotations

import json
import os

from app.core import sync_engine


def _synthetic_fetch(credentials: dict) -> list[dict]:
    """Return per-company rows only when the runner explicitly enables them."""
    if os.environ.get("ENV") != "test" or "PARETO_SYNC_WEIGHTS_FIXTURE_JSON" not in os.environ:
        return _real_fetch(credentials)
    if os.environ.get("PARETO_SYNC_WEIGHTS_FIXTURE_ERROR", "").lower() in {"1", "true"}:
        raise RuntimeError("synthetic ERP unavailable")
    try:
        fixtures = json.loads(os.environ["PARETO_SYNC_WEIGHTS_FIXTURE_JSON"])
    except (json.JSONDecodeError, TypeError) as exc:
        raise RuntimeError("invalid fixture ERP JSON") from exc
    username = str(credentials.get("user") or "")
    rows = fixtures.get(username, []) if isinstance(fixtures, dict) else None
    if not isinstance(rows, list):
        raise RuntimeError("invalid fixture ERP rows")
    return rows


_real_fetch = sync_engine._fetch_erp_material_weights
sync_engine._fetch_erp_material_weights = _synthetic_fetch

from app.main import app  # noqa: E402  (patch source before route calls it)
