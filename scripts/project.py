"""Cross-platform project commands for the Pareto monorepo."""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"


def executable(name: str) -> str:
    candidate = f"{name}.cmd" if sys.platform == "win32" and name == "npm" else name
    resolved = shutil.which(candidate)
    if not resolved:
        raise RuntimeError(f"Required command not found: {name}")
    return resolved


def run(command: list[str], cwd: Path) -> None:
    print(f"\n[{cwd.name}] {' '.join(command)}", flush=True)
    subprocess.run(command, cwd=cwd, check=True)


def backend(*args: str) -> None:
    run([executable("uv"), "run", *args], BACKEND)


def frontend(*args: str) -> None:
    run([executable("npm"), "run", *args], FRONTEND)


def setup() -> None:
    run([executable("uv"), "sync", "--all-groups"], BACKEND)
    run([executable("npm"), "ci"], FRONTEND)


def lint() -> None:
    backend("ruff", "check", "app", "scripts", "tests")
    frontend("lint")


def lint_full() -> None:
    backend("ruff", "check", "app", "scripts", "tests", "--select", "E,F,I")
    frontend("lint")


def test() -> None:
    tests = BACKEND / "tests"
    if tests.exists() and any(tests.rglob("test_*.py")):
        backend("pytest")
    backend("python", "scripts/check_routes.py")


def migrate() -> None:
    backend("python", "scripts/migrate.py")


def openapi(check: bool = False) -> None:
    args = ["python", "scripts/generate_openapi.py"]
    if check:
        args.append("--check")
    backend(*args)
    if not check:
        frontend("api:types")


def typecheck() -> None:
    frontend("typecheck")


def build() -> None:
    frontend("build")


def hygiene() -> None:
    run([sys.executable, str(ROOT / "scripts" / "check_repository_hygiene.py")], ROOT)
    run([sys.executable, str(ROOT / "scripts" / "check_architecture_boundaries.py")], ROOT)


def check() -> None:
    hygiene()
    lint()
    test()
    openapi(check=True)
    typecheck()
    build()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "command",
        choices=[
            "setup",
            "lint",
            "lint-full",
            "test",
            "migrate",
            "openapi",
            "typecheck",
            "build",
            "hygiene",
            "check",
        ],
    )
    args = parser.parse_args()
    commands = {
        "setup": setup,
        "lint": lint,
        "lint-full": lint_full,
        "test": test,
        "migrate": migrate,
        "openapi": openapi,
        "typecheck": typecheck,
        "build": build,
        "hygiene": hygiene,
        "check": check,
    }
    commands[args.command]()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
