"""Regression tests for booting against a clean local database."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parents[1]


def test_init_db_creates_a_fresh_sqlite_database(tmp_path: Path) -> None:
    database_file = tmp_path / "fresh.db"
    environment = os.environ.copy()
    environment.update(
        {
            "ENV": "test",
            "SECRET_KEY": "startup-regression-test",
            "DATABASE_URL": f"sqlite+aiosqlite:///{database_file}",
        }
    )

    result = subprocess.run(
        [
            sys.executable,
            "-c",
            (
                "import asyncio; "
                "from app.core.database import init_db; "
                "asyncio.run(init_db())"
            ),
        ],
        cwd=BACKEND_DIR,
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode == 0, result.stderr or result.stdout
