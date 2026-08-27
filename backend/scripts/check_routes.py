"""Import the FastAPI app and reject duplicate route signatures."""

from __future__ import annotations

import os
from collections import Counter

os.environ.setdefault("ENV", "test")
os.environ.setdefault("SECRET_KEY", "route-check-only")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./route-check.db")

from app.main import app  # noqa: E402


def iter_leaf_routes(routes):
    for route in routes:
        effective_contexts = getattr(route, "effective_route_contexts", None)
        if effective_contexts:
            yield from effective_contexts()
            continue
        nested = getattr(route, "routes", None)
        if nested:
            yield from iter_leaf_routes(nested)
        elif hasattr(route, "path"):
            yield route


def main() -> int:
    signatures = [
        (route.path, tuple(sorted(getattr(route, "methods", ()) or ())))
        for route in iter_leaf_routes(app.routes)
    ]
    duplicates = [signature for signature, count in Counter(signatures).items() if count > 1]
    if duplicates:
        print("duplicate route signatures:")
        for path, methods in duplicates:
            print(f"- {','.join(methods)} {path}")
        return 1
    print(f"route check passed ({len(signatures)} signatures)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
