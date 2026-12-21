"""Fail when local secrets, runtime data, or bloated/forbidden agent artifacts are tracked by Git."""

from __future__ import annotations

import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MAX_ROOT_AGENTS_BYTES = 2048

FORBIDDEN = (
    re.compile(r"(^|/)\.env($|\.)"),
    re.compile(r"(^|/)(evolution_instances|evolution_store|postgres_data)(/|$)"),
    re.compile(r"(^|/)uploads(/|$)"),
    re.compile(r"\.(db|sqlite|sqlite3|dump)$", re.IGNORECASE),
    re.compile(r"(^|/)db_dump\.sql$", re.IGNORECASE),
    re.compile(r"(^|/)(\.agents|\.codegraph)(/|$)"),
    re.compile(r"^\.(?:agent|github/skills|github/agents)(/|$)"),
    re.compile(r"^\.codex/hooks\.json$"),
    re.compile(
        r"^\.(?:agent|agents|github/skills)/.*\.(?:exe|dll|so|dylib)$",
        re.IGNORECASE,
    ),
    re.compile(r"^(?:DESIGN_SYSTEM\.md|PROJECT\.md|TEST_INFRA\.md|TEST_READY\.md)$"),
    re.compile(r"^frontend/DESIGN\.md$"),
    re.compile(r"^frontend/\.claude/CLAUDE\.md$"),
    re.compile(r"^frontend/docs/project_context\.md$"),
)


def is_forbidden(path: str) -> bool:
    if path.endswith(".example"):
        return False
    return any(pattern.search(path) for pattern in FORBIDDEN)


def check_root_agents_budget(root: Path = ROOT) -> str | None:
    agents_file = root / "AGENTS.md"
    if not agents_file.exists():
        return None
    size = agents_file.stat().st_size
    if size > MAX_ROOT_AGENTS_BYTES:
        return (
            f"AGENTS.md is {size} bytes (budget: <= {MAX_ROOT_AGENTS_BYTES} bytes); "
            "move mechanical rules to code/tests/lints instead of prose."
        )
    return None


def main() -> int:
    result = subprocess.run(
        ["git", "ls-files"],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    violations = [
        path
        for path in result.stdout.splitlines()
        if is_forbidden(path) and (ROOT / path).exists()
    ]
    budget_err = check_root_agents_budget(ROOT)
    if budget_err:
        violations.append(budget_err)
    if violations:
        print("Repository hygiene violations found:")
        for path in violations:
            print(f"- {path}")
        return 1
    print("repository hygiene check passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
