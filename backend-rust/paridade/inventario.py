#!/usr/bin/env python3
"""Inventário reprodutível do que a aplicação FastAPI monta neste checkout."""
from __future__ import annotations

import argparse
import importlib
import json
import os
import re
import sys
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
RUST_SRC = ROOT / "backend-rust" / "src"
sys.path.insert(0, str(BACKEND))


def _rust_reachable_files() -> list[Path]:
    """Resolve file-based `mod` declarations starting at the actual binary entrypoint."""
    pending = [RUST_SRC / "main.rs"]
    seen: set[Path] = set()
    while pending:
        file = pending.pop()
        if file in seen or not file.exists():
            continue
        seen.add(file)
        source = file.read_text(encoding="utf-8")
        source = _without_cfg_test(source)
        for name in re.findall(r"\bmod\s+([A-Za-z_][\w]*)\s*;", source):
            candidate = _rust_module_file(file, name)
            if candidate is not None:
                pending.append(candidate)
    return sorted(seen)


def _without_cfg_test(source: str) -> str:
    """Drop test-only modules so their mock routers are not reported as app routes."""
    marker = re.compile(r"#\[cfg\(test\)\]\s*mod\s+\w+\s*\{")
    while match := marker.search(source):
        depth, end = 1, match.end()
        while end < len(source) and depth:
            if source[end] == "{":
                depth += 1
            elif source[end] == "}":
                depth -= 1
            end += 1
        source = source[:match.start()] + source[end:]
    return source


def _matching_delimiter(source: str, start: int, opening: str = "(", closing: str = ")") -> int:
    """Return the index after a balanced delimiter, ignoring quoted strings/comments."""
    depth, quote, escaped, line_comment, block_comment = 0, None, False, False, 0
    i = start
    while i < len(source):
        char = source[i]
        nxt = source[i:i + 2]
        if line_comment:
            if char == "\n":
                line_comment = False
        elif block_comment:
            if nxt == "/*":
                block_comment += 1
                i += 1
            elif nxt == "*/":
                block_comment -= 1
                i += 1
        elif quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
        elif nxt == "//":
            line_comment = True
            i += 1
        elif nxt == "/*":
            block_comment = 1
            i += 1
        elif char in ('"', "'"):
            # Rust lifetimes are not string literals.
            if char == "'" and i + 2 < len(source) and (source[i + 2] == "_" or source[i + 2].isalpha()):
                i += 1
                continue
            quote = char
        elif char == opening:
            depth += 1
        elif char == closing:
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    return len(source)


def _normalize_rust_path(path: str) -> str:
    path = re.sub(r":([A-Za-z_][A-Za-z0-9_]*)", r"{\1}", path.strip())
    path = re.sub(r"/{2,}", "/", path)
    if not path.startswith("/"):
        path = "/" + path
    return path or "/"


def _join_rust_prefix(prefix: str, path: str) -> str:
    if not prefix:
        return _normalize_rust_path(path)
    return _normalize_rust_path(prefix.rstrip("/") + "/" + path.lstrip("/"))


def _rust_router_body(file: Path, name: str) -> str | None:
    source = _without_cfg_test(file.read_text(encoding="utf-8"))
    match = re.search(rf"\bfn\s+{re.escape(name)}\s*\([^)]*\)[^{{;]*\{{", source, re.S)
    if not match:
        return None
    opening = source.find("{", match.start())
    end = _matching_delimiter(source, opening, "{", "}")
    return source[opening + 1:end - 1]


def _rust_module_file(parent: Path, module_path: str) -> Path | None:
    current = parent
    for part in module_path.split("::"):
        if part == "crate":
            current = RUST_SRC / "main.rs"
            continue
        if part == "self":
            continue
        if current.is_file():
            base = current.parent if current.stem in {"main", "lib", "mod"} else current.parent / current.stem
        else:
            base = current
        if part == "super":
            current = base.parent
            continue
        if current.is_file():
            source = _without_cfg_test(current.read_text(encoding="utf-8"))
            explicit = re.search(
                rf'(?m)^\s*#\[\s*path\s*=\s*"([^"\n]+)"\s*\]\s*'
                rf'(?:pub(?:\([^)]*\))?\s+)?mod\s+{re.escape(part)}\s*;',
                source,
            )
            if explicit:
                candidate = Path(os.path.normpath(current.parent / explicit.group(1)))
                if not candidate.is_file():
                    return None
                current = candidate
                continue
        candidates = (base / f"{part}.rs", base / part / "mod.rs")
        found = next((p for p in candidates if p.exists()), None)
        if found is None:
            return None
        current = found
    return current


def _rust_route_calls(body: str) -> list[tuple[str, str]]:
    rows = []
    for match in re.finditer(r"\.route\s*\(", body):
        start = match.end() - 1
        end = _matching_delimiter(body, start)
        args = body[start + 1:end - 1]
        path_match = re.match(r'\s*"([^"\n]+)"\s*,', args)
        if not path_match:
            continue
        methods = {m.group(1).lower() for m in re.finditer(r"(?:routing::)?\b(get|post|put|patch|delete|head|options|trace)\s*\(", args)}
        rows.extend((method.upper(), path_match.group(1)) for method in sorted(methods))
    return rows


def _rust_routes() -> dict[str, Any]:
    entry = RUST_SRC / "main.rs"
    files = _rust_reachable_files()
    rows: list[dict[str, Any]] = []
    reached: set[Path] = set()
    empty_routers: set[str] = set()

    def collect_router(file: Path, function: str, prefix: str = "", stack: tuple[Path, ...] = ()) -> None:
        if file in stack:
            return
        body = _rust_router_body(file, function)
        label = file.relative_to(ROOT).as_posix() + f"::{function}"
        if body is None:
            return
        reached.add(file)
        own_routes = _rust_route_calls(body)
        before = len(rows)
        for method, path in own_routes:
            rows.append({"method": method, "path": _join_rust_prefix(prefix, path), "file": file.relative_to(ROOT).as_posix(), "router": label})

        # Follow only routers explicitly merged or nested by this router function.
        covered_until = -1
        for match in re.finditer(r"\.(merge|nest)\s*\(", body):
            if match.start() < covered_until:
                continue
            call_start = match.end() - 1
            call_end = _matching_delimiter(body, call_start)
            if match.group(1) == "nest":
                covered_until = call_end
            args = body[call_start + 1:call_end - 1]
            nested_prefix = prefix
            nested_args = args
            if match.group(1) == "nest":
                path_match = re.match(r'\s*"([^"\n]+)"\s*,\s*', args)
                if path_match:
                    nested_prefix = _join_rust_prefix(prefix, path_match.group(1))
                    nested_args = args[path_match.end():]
            for path_match in re.finditer(r"([A-Za-z_][\w]*(?:::[A-Za-z_][\w]*)*)::router\s*\(\s*\)", nested_args):
                target = _rust_module_file(file, path_match.group(1))
                if target:
                    collect_router(target, "router", nested_prefix, stack + (file,))
        if len(rows) == before and not re.search(r"\.(?:merge|nest)\s*\(", body):
            empty_routers.add(label)

    # build_app is the binary's actual router root. Direct routes in it are included;
    # module routers count only if connected by merge/nest from this root.
    root_body = _rust_router_body(entry, "build_app") or ""
    reached.add(entry)
    for method, path in _rust_route_calls(root_body):
        rows.append({"method": method, "path": _normalize_rust_path(path), "file": entry.relative_to(ROOT).as_posix(), "router": "backend-rust/src/main.rs::build_app"})
    covered_until = -1
    for match in re.finditer(r"\.(merge|nest)\s*\(", root_body):
        if match.start() < covered_until:
            continue
        start = match.end() - 1
        end = _matching_delimiter(root_body, start)
        if match.group(1) == "nest":
            covered_until = end
        args = root_body[start + 1:end - 1]
        nested_prefix, nested_args = "", args
        if match.group(1) == "nest":
            path_match = re.match(r'\s*"([^"\n]+)"\s*,\s*', args)
            if path_match:
                nested_prefix = _normalize_rust_path(path_match.group(1))
                nested_args = args[path_match.end():]
        for path_match in re.finditer(r"([A-Za-z_][\w]*(?:::[A-Za-z_][\w]*)*)::router\s*\(\s*\)", nested_args):
            target = _rust_module_file(entry, path_match.group(1))
            if target:
                collect_router(target, "router", nested_prefix, (entry,))

    # A single operation can be declared through multiple merges; expose it once and
    # retain all static source locations as provenance.
    unique: dict[tuple[str, str], dict[str, Any]] = {}
    for row in rows:
        key = row["method"], row["path"]
        if key not in unique:
            unique[key] = {"method": row["method"], "path": row["path"], "sources": [], "routers": []}
        for field in ("file", "router"):
            value = row[field]
            target = "sources" if field == "file" else "routers"
            if value not in unique[key][target]:
                unique[key][target].append(value)
    declared = sorted(unique.values(), key=lambda row: (row["path"], row["method"]))
    for file in reached:
        source = file.read_text(encoding="utf-8")
        for method, path, reason in re.findall(
            r"(?m)^\s*// parity-placeholder: ([A-Z]+) (/\S+) - ([^\r\n]+)$", source,
        ):
            route = unique.get((method, _normalize_rust_path(path)))
            if route and file.relative_to(ROOT).as_posix() in route["sources"]:
                route["placeholder_reason"] = reason.strip()
    return {
        "entrypoint": "backend-rust/src/main.rs::build_app",
        "binary_module_files": [p.relative_to(ROOT).as_posix() for p in files],
        "router_files_reached": sorted(p.relative_to(ROOT).as_posix() for p in reached),
        "empty_routers": sorted(empty_routers),
        "declared_routes": declared,
        "operation_count": len(declared),
        "note": "declarações HTTP estáticas no grafo de merge/nest iniciado em build_app; operações deduplicadas por método+caminho e parâmetros Axum normalizados para {param}. Montagem estática não prova resposta HTTP nem igualdade com Python.",
    }


def _owner(route: dict[str, Any]) -> str:
    module, path = route.get("module", ""), route["path"]
    module_owners = {
        "sales": "sales_extra", "finance": "finance", "inventory": "supply", "purchase": "supply",
        "tasks": "work", "home": "work", "notifications": "work",
        "organization": "organization", "auth": "organization", "admin": "organization", "presence": "organization",
        "shipping": "logistics", "romaneio": "logistics", "rma": "logistics",
        "integrations": "integrations", "mercado_livre": "integrations", "cron": "integrations",
        "forecasting": "intelligence", "bot_query": "intelligence", "ads": "intelligence",
        "reports": "intelligence", "search": "intelligence",
    }
    for module_name, owner in module_owners.items():
        if module.startswith(f"app.modules.{module_name}."):
            return owner
    if module.startswith("fastapi.") or module == "app.main" or path in {"/", "/health", "/docs", "/redoc", "/openapi.json", "/docs/oauth2-redirect"}:
        return "infra_http"
    if any(part in path for part in ("/observability", "/health", "/docs", "/openapi")):
        return "infra_http"
    if any(part in path for part in ("/ads", "/search", "/reports", "/forecast", "/bot-query")):
        return "intelligence"
    if any(part in path for part in ("/cron", "/sync")):
        return "integrations"
    if any(part in path for part in ("/tasks", "/home", "/notifications")):
        return "work"
    if any(part in path for part in ("/config", "/audit", "/presence", "/organization", "/auth", "/members", "/teams", "/admin")):
        return "organization"
    if module.startswith(("app.modules.forecasting", "app.modules.bot_query")):
        return "intelligence"
    if module.startswith(("app.modules.cron", "app.modules.integrations", "app.modules.mercado_livre")):
        return "integrations"
    owners = {"audit": "organization", "config": "organization", "observability": "infra_http"}
    module_name = module.rsplit(".", 1)[-1]
    return owners.get(module_name, "infra_http")


def _rust_owner(path: str) -> str:
    """Classify Rust operations for a structural catalog summary only."""
    prefixes = (
        ("/api/v1/sales", "sales_extra"), ("/api/v1/finance", "finance"),
        ("/api/v1/inventory", "supply"), ("/api/v1/purchase", "supply"),
        ("/api/v1/tasks", "work"), ("/api/v1/home", "work"),
        ("/api/v1/notifications", "work"), ("/api/v1/organization", "organization"),
        ("/api/v1/auth", "organization"), ("/api/v1/admin", "organization"),
        ("/api/v1/audit", "organization"), ("/api/v1/teams", "organization"),
        ("/api/v1/members", "organization"),
        ("/api/v1/presence", "organization"), ("/api/v1/shipping", "logistics"),
        ("/api/v1/romaneio", "logistics"), ("/api/v1/rma", "logistics"),
        ("/api/v1/correios", "logistics"), ("/api/v1/refunds", "logistics"),
        ("/api/v1/integrations", "integrations"), ("/api/v1/mercado-livre", "integrations"),
        ("/api/v1/cron", "integrations"), ("/api/v1/forecast", "intelligence"),
        ("/api/v1/bot-query", "intelligence"), ("/api/v1/ads", "intelligence"),
        ("/api/v1/reports", "intelligence"), ("/api/v1/search", "intelligence"),
    )
    for prefix, owner in prefixes:
        if path == prefix or path.startswith(prefix + "/"):
            return owner
    return "infra_http"


def _routes(app: Any, prefix: str = "", ancestors: tuple[str, ...] = ()) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for route in getattr(app, "routes", []):
        # FastAPI 0.12x keeps included APIRouters lazy as _IncludedRouter objects.
        # Walk their source router and apply the stored mount prefix recursively.
        if type(route).__name__ == "_IncludedRouter":
            context = getattr(route, "include_context", None)
            child_prefix = getattr(context, "prefix", "")
            full_prefix = prefix.rstrip("/") + "/" + child_prefix.lstrip("/") if prefix else child_prefix
            rows.extend(_routes(route.original_router, full_prefix, ancestors))
            continue
        path = str(getattr(route, "path", ""))
        full_path = prefix.rstrip("/") + "/" + path.lstrip("/") if prefix else path
        name = getattr(route, "name", "")
        endpoint = getattr(route, "endpoint", None)
        module = getattr(endpoint, "__module__", "") if endpoint else ""
        methods = sorted(getattr(route, "methods", None) or [])
        if methods:
            for method in methods:
                rows.append({"kind": "http", "method": method, "path": full_path,
                             "name": name, "module": module, "mounts": list(ancestors)})
        elif any(cls.__name__ == "WebSocketRoute" for cls in type(route).__mro__):
            rows.append({"kind": "websocket", "method": "WEBSOCKET", "path": full_path,
                         "name": name, "module": module, "mounts": list(ancestors)})
        child = getattr(route, "app", None)
        if type(route).__name__ == "Mount":
            rows.append({"kind": "mount", "method": "MOUNT", "path": full_path,
                         "name": name, "module": type(child).__module__ if child else "",
                         "mounts": list(ancestors)})
        if child is not None and hasattr(child, "routes"):
            rows.extend(_routes(child, full_path, ancestors + (full_path,)))
    return rows


def _openapi_operations(document: dict[str, Any]) -> set[tuple[str, str]]:
    operations = set()
    for path, item in document.get("paths", {}).items():
        for method in item:
            if method.lower() in {"get", "post", "put", "patch", "delete", "head", "options", "trace"}:
                operations.add((method.upper(), path))
    return operations


def _frontend_consumers() -> list[dict[str, str]]:
    source_root = ROOT / "frontend" / "src"
    # The scanner reads API-library calls written with strings or template literals.
    call_re = re.compile(r"\bapi\.(get|post|put|patch|delete)\s*(?:<[^>]*>)?\s*\(\s*([`\"'])(.*?)\2", re.S)
    rows = []
    for file in source_root.rglob("*"):
        if (file.suffix not in {".ts", ".tsx", ".js", ".jsx"}
                or {"generated", "__tests__"}.intersection(file.parts)
                or file.stem.endswith((".test", ".spec"))):
            continue
        try:
            source = file.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        for match in call_re.finditer(source):
            template = match.group(3).strip()
            if not template.startswith("/"):
                continue
            rows.append({"method": match.group(1).upper(), "path": template,
                         "file": file.relative_to(ROOT).as_posix(),
                         "line": str(source.count("\n", 0, match.start()) + 1),
                         "dynamic": "${" in template})
    return sorted(rows, key=lambda x: (x["path"], x["method"], x["file"], int(x["line"])))


def route_shape(path: str) -> str:
    return re.sub(r"\{[A-Za-z_]\w*(?=[:}])", "{", path)


def route_shapes(operations):
    """Ignore capture names, preserving the method, literal segments and converters."""
    return {(method, route_shape(path)) for method, path in operations}


def frontend_pending_operations(consumers, python_operations, rust_operations, api_prefix, *, placeholders=None):
    """Link identifiable frontend calls to Python routes without a direct Rust match."""
    python_by_shape = {
        (method, route_shape(path)): path for method, path in python_operations
    }
    placeholders = placeholders or {}
    rust_shapes = route_shapes(rust_operations) - placeholders.keys()
    pending = {}
    for site in consumers:
        path = site["path"].split("?", 1)[0]
        path = re.sub(r"(?<=/)\$\{[\w.]+\}(?=/|$)", "{}", path)
        if "${" in path or not path.startswith("/"):
            continue
        path = api_prefix.rstrip("/") + path
        method = site["method"]
        requested = (method, path)
        alternate = (method, path.rstrip("/") if path.endswith("/") else path + "/")
        python_route = python_by_shape.get(requested) or python_by_shape.get(alternate)
        if python_route is None or requested in rust_shapes:
            continue
        operation = pending.setdefault(requested, {
            "method": method,
            "requested_path_shape": path,
            "python_path": python_route,
            "rust_path_with_alternate_trailing_slash": alternate[1] if alternate in rust_shapes else None,
            "callsites": [],
        })
        if requested in placeholders:
            operation["rust_placeholder_reason"] = placeholders[requested]
        operation["callsites"].append({"file": site["file"], "line": site["line"]})
    return [pending[key] for key in sorted(pending)]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, help="JSON de inventário; por padrão imprime stdout")
    args = parser.parse_args()

    output_path = args.output.resolve() if args.output else None
    os.chdir(BACKEND)
    app_module = importlib.import_module("app.main")
    app = app_module.app
    mounted = _routes(app)
    for row in mounted:
        if row["kind"] == "http":
            row["owner"] = _owner(row)
    actual = {(r["method"], r["path"]) for r in mounted if r["kind"] == "http"}
    websocket = {(r["method"], r["path"]) for r in mounted if r["kind"] == "websocket"}
    versioned = json.loads((ROOT / "openapi.json").read_text(encoding="utf-8"))
    generated = app.openapi()
    versioned_ops = _openapi_operations(versioned)
    generated_ops = _openapi_operations(generated)
    rust = _rust_routes()
    python_operations = {(r["method"], r["path"]): r["owner"] for r in mounted if r["kind"] == "http"}
    rust_operations = {(r["method"], r["path"]): _rust_owner(r["path"]) for r in rust["declared_routes"]}
    placeholders = {
        (r["method"], route_shape(r["path"])): r["placeholder_reason"]
        for r in rust["declared_routes"] if "placeholder_reason" in r
    }
    matching_shapes = route_shapes(python_operations) & route_shapes(rust_operations)
    structural = set(python_operations) & set(rust_operations)
    api_prefix = getattr(importlib.import_module("app.core.config"), "settings").API_V1_STR
    frontend_consumers = _frontend_consumers()
    areas = ("sales_extra", "finance", "supply", "work", "organization", "logistics", "integrations", "intelligence", "infra_http")
    result = {
        "source": {"application": "backend/app/main.py importada; rotas recursivas da app montada",
                   "openapi_versioned": "openapi.json", "frontend": "frontend/src literal api.<method>(path) scan"},
        "environment": {"mcp_http_mounted": bool(getattr(app.state, "mcp_subapp", None)),
                        "api_prefix": api_prefix},
        "counts": {"mounted_http": len(actual), "mounted_websocket": len(websocket),
                   "mounted_mounts": sum(r["kind"] == "mount" for r in mounted),
                   "openapi_versioned": len(versioned_ops), "openapi_generated": len(generated_ops)},
        "owners": {name: sum(row.get("owner") == name for row in mounted if row["kind"] == "http")
                   for name in ("sales_extra", "finance", "supply", "work", "organization", "logistics", "integrations", "intelligence", "infra_http")},
        "mounted": sorted(mounted, key=lambda x: (x["path"], x["method"])),
        "openapi": {
            "versioned_missing_from_generated": [list(x) for x in sorted(versioned_ops - generated_ops)],
            "generated_missing_from_versioned": [list(x) for x in sorted(generated_ops - versioned_ops)],
            "versioned_missing_from_mounted": [list(x) for x in sorted(versioned_ops - actual)],
            "mounted_http_missing_from_versioned": [list(x) for x in sorted(actual - versioned_ops)],
            "generated_missing_from_mounted": [list(x) for x in sorted(generated_ops - actual)],
            "mounted_http_missing_from_generated": [list(x) for x in sorted(actual - generated_ops)],
        },
        "rust_axum": rust,
        "catalog_comparison": {
            "definition": "exact method+path match after Axum path-parameter normalization; structural only, not HTTP behavior",
            "python_mounted_http_operations": len(python_operations),
            "rust_mounted_http_operations": len(rust_operations),
            "structural_matches": len(structural),
            "matches_ignoring_parameter_names": len(matching_shapes),
            "matches_excluding_known_placeholders": len(matching_shapes - placeholders.keys()),
            "known_placeholders": [
                {"method": method, "path_shape": path, "reason": reason}
                for (method, path), reason in sorted(placeholders.items())
            ],
            "python_without_rust_match": len(set(python_operations) - set(rust_operations)),
            "rust_without_python_match": len(set(rust_operations) - set(python_operations)),
            "by_area": {area: {
                "python_mounted": sum(owner == area for owner in python_operations.values()),
                "rust_mounted": sum(owner == area for owner in rust_operations.values()),
                "structural_matches": sum(rust_operations.get(operation) == area for operation in structural),
            } for area in areas},
        },
        "non_http_and_conditional": {
            "static_uploads": [row for row in mounted if row["kind"] == "mount"],
            "websocket": [row for row in mounted if row["kind"] == "websocket"],
            "mcp": {"mounted": bool(getattr(app.state, "mcp_subapp", None)),
                    "condition": "feature/configuration, client rule and resource URL; see catalogo_nao_http.json"},
        },
        "frontend_consumers": frontend_consumers,
        "frontend_pending_operations": frontend_pending_operations(
            frontend_consumers, python_operations, rust_operations, api_prefix, placeholders=placeholders,
        ),
    }
    rendered = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if output_path:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(rendered, encoding="utf-8")
    else:
        print(rendered, end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
