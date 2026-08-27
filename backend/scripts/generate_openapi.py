"""Generate or validate the repository OpenAPI contract."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPOSITORY_DIR = BACKEND_DIR.parent
OUTPUT_FILE = REPOSITORY_DIR / "openapi.json"

sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("ENV", "test")
os.environ.setdefault("SECRET_KEY", "openapi-generation-only")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./openapi.db")

from app.main import app  # noqa: E402


def render_openapi() -> str:
    return json.dumps(
        app.openapi(),
        ensure_ascii=False,
        indent=2,
        sort_keys=True,
    ) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--check",
        action="store_true",
        help="Fail when openapi.json differs from the FastAPI application.",
    )
    args = parser.parse_args()
    rendered = render_openapi()

    if args.check:
        if not OUTPUT_FILE.exists() or OUTPUT_FILE.read_text(encoding="utf-8") != rendered:
            print("openapi.json is stale; run: python scripts/project.py openapi")
            return 1
        print("openapi.json is up to date")
        return 0

    OUTPUT_FILE.write_text(rendered, encoding="utf-8", newline="\n")
    print(f"wrote {OUTPUT_FILE}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
