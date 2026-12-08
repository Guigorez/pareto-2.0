"""Focused tests for the static Axum router graph inventory."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import inventario


class RustRouterInventoryTests(unittest.TestCase):
    def test_mounted_placeholder_remains_a_frontend_gap(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "backend-rust" / "src"
            src.mkdir(parents=True)
            (src / "main.rs").write_text(
                '// parity-placeholder: POST /api/v1/purchase/simulate - HTTP 501\n'
                'fn build_app() { Router::new().route("/api/v1/purchase/simulate", post(simulate)); }',
                encoding="utf-8",
            )
            with patch.object(inventario, "ROOT", root), patch.object(inventario, "RUST_SRC", src):
                route, = inventario._rust_routes()["declared_routes"]

        operation = (route["method"], route["path"])
        self.assertEqual(route["placeholder_reason"], "HTTP 501")
        calls = [{"method": "POST", "path": "/purchase/simulate", "file": "purchase.ts", "line": "804"}]
        self.assertEqual(inventario.frontend_pending_operations(calls, [operation], [operation], "/api/v1"), [])
        pending = inventario.frontend_pending_operations(
            calls, [operation], [operation], "/api/v1",
            placeholders={operation: route["placeholder_reason"]},
        )
        self.assertEqual(pending[0]["rust_placeholder_reason"], "HTTP 501")

    def test_frontend_pending_operations_match_only_identifiable_paths(self) -> None:
        python = {
            ("GET", "/api/v1/tasks/{task_id}/context"),
            ("POST", "/api/v1/teams/"),
            ("GET", "/api/v1/tasks/{task_id}/status"),
            ("GET", "/api/v1/products"),
        }
        rust = {
            ("POST", "/api/v1/teams/"),
            ("GET", "/api/v1/tasks/{id}/status"),
        }
        calls = [
            {"method": "GET", "path": "/tasks/${task.id}/context?details=true", "file": "screen.tsx", "line": "17"},
            {"method": "GET", "path": "/tasks/${id}/context", "file": "hook.ts", "line": "4"},
            {"method": "GET", "path": "/tasks/${id}/status", "file": "hook.ts", "line": "8"},
            {"method": "POST", "path": "/teams", "file": "admin.ts", "line": "12"},
            {"method": "GET", "path": "/products${filter}", "file": "api.ts", "line": "3"},
            {"method": "GET", "path": "/next-only", "file": "api.ts", "line": "15"},
        ]
        self.assertEqual(inventario.frontend_pending_operations(calls, python, rust, "/api/v1"), [
            {
                "method": "GET",
                "requested_path_shape": "/api/v1/tasks/{}/context",
                "python_path": "/api/v1/tasks/{task_id}/context",
                "rust_path_with_alternate_trailing_slash": None,
                "callsites": [{"file": "screen.tsx", "line": "17"}, {"file": "hook.ts", "line": "4"}],
            },
            {
                "method": "POST",
                "requested_path_shape": "/api/v1/teams",
                "python_path": "/api/v1/teams/",
                "rust_path_with_alternate_trailing_slash": "/api/v1/teams/",
                "callsites": [{"file": "admin.ts", "line": "12"}],
            },
        ])

    def test_route_shapes_preserve_methods_literals_and_converters(self) -> None:
        shapes = inventario.route_shapes
        self.assertEqual(shapes([("GET", "/items/{sku}")]), shapes([("GET", "/items/{code}")]))
        for different in [("POST", "/items/{code}"), ("GET", "/item/{sku}"), ("GET", "/items/{sku:path}")]:
            self.assertNotEqual(shapes([("GET", "/items/{sku}")]), shapes([different]))

    def test_follows_only_merged_routers_and_normalizes_prefix_and_params(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "backend-rust" / "src"
            (src / "domains").mkdir(parents=True)
            (src / "main.rs").write_text(
                'mod domains;\nfn build_app() { Router::new().route("/health", get(health)).merge(domains::router()); }',
                encoding="utf-8",
            )
            (src / "domains" / "mod.rs").write_text(
                'mod active; mod empty;\n'
                'fn router() { Router::new().merge(empty::router()).nest("/api/v1", Router::new().merge(active::router())); }',
                encoding="utf-8",
            )
            (src / "domains" / "active.rs").write_text(
                'fn router() { Router::new().route("/items/:item_id", get(read).post(create)); }',
                encoding="utf-8",
            )
            (src / "domains" / "empty.rs").write_text(
                'fn router() { Router::new() }', encoding="utf-8"
            )
            with patch.object(inventario, "ROOT", root), patch.object(inventario, "RUST_SRC", src):
                result = inventario._rust_routes()

        routes = {(row["method"], row["path"]) for row in result["declared_routes"]}
        self.assertEqual(routes, {
            ("GET", "/health"),
            ("GET", "/api/v1/items/{item_id}"),
            ("POST", "/api/v1/items/{item_id}"),
        })
        self.assertIn("backend-rust/src/domains/empty.rs::router", result["empty_routers"])
        self.assertNotIn("backend-rust/src/domains/unmerged.rs", result["router_files_reached"])
        self.assertEqual(result["operation_count"], 3)

    def test_binary_router_contains_known_route_and_omits_known_absent_endpoint(self) -> None:
        result = inventario._rust_routes()
        operations = {(row["method"], row["path"]) for row in result["declared_routes"]}
        self.assertIn(("GET", "/api/v1/sales/dashboard"), operations)
        self.assertIn(("GET", "/api/v1/purchase/costs"), operations)
        self.assertIn(("PUT", "/api/v1/purchase/costs/{cost_id}"), operations)
        self.assertIn(("POST", "/api/v1/tasks/boards"), operations)
        # Structural presence is not proof of matching tie-break behavior.
        self.assertIn(("GET", "/api/v1/sales/analytics/product/{sku}/channels"), operations)
        # Retrospective is mounted in the graph, but mounting alone is not flow evidence.
        self.assertIn(("GET", "/api/v1/sales/analytics/retrospective"), operations)
        self.assertIn(("GET", "/health"), operations)
        self.assertNotIn(("GET", "/api/v1/finance"), operations)

    def test_resolves_a_nested_router_declared_with_a_path_attribute(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "backend-rust" / "src"
            domains = src / "domains"
            domains.mkdir(parents=True)
            (src / "main.rs").write_text(
                'mod domains;\nfn build_app() { Router::new().merge(domains::router()); }', encoding="utf-8",
            )
            (src / "domains.rs").write_text(
                'mod parent;\nfn router() { Router::new().merge(parent::router()); }', encoding="utf-8",
            )
            (domains / "parent.rs").write_text(
                '#[path = "sibling.rs"]\nmod child;\nfn router() { Router::new().merge(child::router()); }', encoding="utf-8",
            )
            (domains / "sibling.rs").write_text('fn router() { Router::new().route("/resource", get(read)); }', encoding="utf-8")
            with patch.object(inventario, "ROOT", root), patch.object(inventario, "RUST_SRC", src):
                result = inventario._rust_routes()
        self.assertEqual(result["declared_routes"][0]["path"], "/resource")
        self.assertIn("backend-rust/src/domains/sibling.rs", result["binary_module_files"])

    def test_rust_area_classifier_keeps_domain_and_infrastructure_separate(self) -> None:
        self.assertEqual(inventario._rust_owner("/api/v1/purchase/costs"), "supply")
        self.assertEqual(inventario._rust_owner("/api/v1/tasks/boards"), "work")
        self.assertEqual(inventario._rust_owner("/health"), "infra_http")


if __name__ == "__main__":
    unittest.main()
