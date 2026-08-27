"""Fail when local secrets or runtime data are tracked by Git."""

from __future__ import annotations

import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN = (
    re.compile(r"(^|/)\.env($|\.)"),
    re.compile(r"(^|/)(evolution_instances|evolution_store|postgres_data)(/|$)"),
    re.compile(r"(^|/)uploads(/|$)"),
    re.compile(r"\.(db|sqlite|sqlite3|dump)$", re.IGNORECASE),
    re.compile(r"(^|/)db_dump\.sql$", re.IGNORECASE),
)


def is_forbidden(path: str) -> bool:
    if path.endswith(".example"):
        return False
    return any(pattern.search(path) for pattern in FORBIDDEN)


def main() -> int:
    result = subprocess.run(
        ["git", "ls-files"],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    violations = [path for path in result.stdout.splitlines() if is_forbidden(path)]
    if violations:
        print("Forbidden local/runtime files are tracked:")
        for path in violations:
            print(f"- {path}")
        return 1
    print("repository hygiene check passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
