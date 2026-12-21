"""Enforce monorepo architectural and security boundaries mechanically.

Replaces prose-only rules previously scattered across docs/ARCHITECTURE.md,
docs/PARETO_SALES_RECONCILIATION.md, DESIGN_SYSTEM.md, and frontend/docs/.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

FRONTEND_SRC = ROOT / "frontend" / "src"
MONITOR_DIR = ROOT / "technical_monitor"
BACKEND_APP = ROOT / "backend" / "app"

FRONTEND_FORBIDDEN_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "frontend must not import database drivers directly",
        re.compile(
            r"""(?:from\s+["']|require\(\s*["'])(?:pg|postgres|sqlite3|better-sqlite3|mysql2|prisma|@prisma/client|drizzle-orm)(?:["'/])"""
        ),
    ),
    (
        "frontend must not reference DATABASE_URL",
        re.compile(r"\bDATABASE_URL\b"),
    ),
    (
        "frontend must not import backend/ or backend-rust/ directly",
        re.compile(r"""(?:from\s+["']|import\s+["'])(?:\.\./)+backend(?:-rust)?/"""),
    ),
    (
        "frontend must not import uninstalled ghost library @astryxdesign/core",
        re.compile(r"""(?:from\s+["']|import\s+["']|require\(\s*["'])@astryxdesign/core"""),
    ),
    (
        "frontend must not link to removed legacy English UI route /sales/goals",
        re.compile(r"""(?:href=|router\.push\(|redirect\()\s*["'`]/sales/goals(?:/|["'`?])"""),
    ),
)

MONITOR_FORBIDDEN_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "technical_monitor must remain read-only and never access CRON_SECRET",
        re.compile(r"\b(?:CRON_SECRET|X-Cron-Secret)\b", re.IGNORECASE),
    ),
    (
        "technical_monitor must not trigger sync/reconciliation endpoints",
        re.compile(r"/sync/(?:reconcile-recent|resync-range)"),
    ),
)

BACKEND_SECRET_LOG_PATTERN = re.compile(
    r"""(?:logger|logging|log)\.\w+\([^)]*(?:CRON_SECRET|X-Cron-Secret)""",
    re.IGNORECASE,
)


def scan_tree(
    base_dir: Path,
    extensions: tuple[str, ...],
    rules: tuple[tuple[str, re.Pattern[str]], ...],
    exclude_parts: tuple[str, ...] = ("__tests__", "node_modules", "__pycache__"),
) -> list[str]:
    violations: list[str] = []
    if not base_dir.exists():
        return violations
    for file_path in sorted(base_dir.rglob("*")):
        if not file_path.is_file():
            continue
        if any(part in exclude_parts for part in file_path.parts):
            continue
        if file_path.suffix.lower() not in extensions:
            continue
        try:
            text = file_path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        rel = file_path.relative_to(ROOT).as_posix()
        for message, pattern in rules:
            for match in pattern.finditer(text):
                line_no = text.count("\n", 0, match.start()) + 1
                violations.append(f"{rel}:{line_no}: {message}")
    return violations


def scan_backend_secret_logs(base_dir: Path = BACKEND_APP) -> list[str]:
    violations: list[str] = []
    if not base_dir.exists():
        return violations
    for file_path in sorted(base_dir.rglob("*.py")):
        if "__pycache__" in file_path.parts:
            continue
        try:
            text = file_path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        rel = file_path.relative_to(ROOT).as_posix()
        for match in BACKEND_SECRET_LOG_PATTERN.finditer(text):
            line_no = text.count("\n", 0, match.start()) + 1
            violations.append(
                f"{rel}:{line_no}: must not log CRON_SECRET / X-Cron-Secret"
            )
    return violations


def check_all(root: Path = ROOT) -> list[str]:
    violations: list[str] = []
    violations.extend(
        scan_tree(
            root / "frontend" / "src",
            (".ts", ".tsx", ".js", ".jsx", ".mjs"),
            FRONTEND_FORBIDDEN_PATTERNS,
        )
    )
    violations.extend(
        scan_tree(
            root / "technical_monitor",
            (".py", ".js", ".ts", ".html"),
            MONITOR_FORBIDDEN_PATTERNS,
        )
    )
    violations.extend(scan_backend_secret_logs(root / "backend" / "app"))
    return violations


def main() -> int:
    violations = check_all(ROOT)
    if violations:
        print("Architecture boundary violations found:")
        for v in violations:
            print(f"- {v}")
        return 1
    print("architecture boundary check passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
