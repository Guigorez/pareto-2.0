"""Tests for the bounded server-side metrics collector."""

from __future__ import annotations

from app.modules.observability.metrics import HttpMetricsCollector, normalize_path


def test_normalize_path_prefers_route_template_and_redacts_common_ids() -> None:
    assert normalize_path(
        "/api/v1/tasks/123?token=must-not-be-kept",
        "/api/v1/tasks/{task_id}",
    ) == "/api/v1/tasks/{task_id}"
    assert normalize_path(
        "/api/v1/tasks/123?token=must-not-be-kept"
    ) == "/api/v1/tasks/{id}"
    assert normalize_path(
        "/api/v1/users/550e8400-e29b-41d4-a716-446655440000"
    ) == "/api/v1/users/{id}"


def test_snapshot_is_scoped_and_calculates_latency_and_errors() -> None:
    collector = HttpMetricsCollector(window_seconds=60, max_samples_per_route=10)
    collector.record(
        company_id=1,
        method="get",
        path="/api/v1/tasks",
        status_code=200,
        duration_ms=10,
        observed_at=100,
    )
    collector.record(
        company_id=1,
        method="GET",
        path="/api/v1/tasks/20",
        route_template="/api/v1/tasks/{task_id}",
        status_code=503,
        duration_ms=80,
        observed_at=101,
    )
    collector.record(
        company_id=1,
        method="GET",
        path="/api/v1/tasks/21",
        route_template="/api/v1/tasks/{task_id}",
        status_code=422,
        duration_ms=30,
        observed_at=102,
    )
    collector.record(
        company_id=2,
        method="GET",
        path="/api/v1/tasks",
        status_code=500,
        duration_ms=999,
        observed_at=102,
    )

    snapshot = collector.snapshot(company_id=1, now=103)

    assert snapshot["sampled_requests"] == 3
    assert snapshot["sampled_errors"] == 1
    assert snapshot["sampled_client_errors"] == 1
    assert {route["path"] for route in snapshot["routes"]} == {
        "/api/v1/tasks",
        "/api/v1/tasks/{task_id}",
    }
    task_detail = next(
        route for route in snapshot["routes"] if route["path"] == "/api/v1/tasks/{task_id}"
    )
    assert task_detail["samples"] == 2
    assert task_detail["errors"] == 1
    assert task_detail["client_errors"] == 1
    assert task_detail["p50_ms"] == 30.0
    assert task_detail["p95_ms"] == 80.0
    assert task_detail["last_status"] == 422


def test_collector_is_bounded_and_expires_old_samples() -> None:
    collector = HttpMetricsCollector(
        window_seconds=10,
        max_samples_per_route=2,
        max_route_keys=2,
    )
    for index in range(5):
        collector.record(
            company_id=1,
            method="GET",
            path="/api/v1/items",
            status_code=200,
            duration_ms=index,
            observed_at=100 + index,
        )

    snapshot = collector.snapshot(company_id=1, now=104)
    assert snapshot["routes"][0]["samples"] == 2
    assert snapshot["routes"][0]["p50_ms"] == 3.0

    expired = collector.snapshot(company_id=1, now=115)
    assert expired["sampled_requests"] == 0
    assert expired["routes"] == []
