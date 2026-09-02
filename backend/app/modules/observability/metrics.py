"""Small, bounded, process-local HTTP metrics collector.

This collector is intentionally not a replacement for Sentry, a metrics
backend, or an APM product. It gives the technical console a truthful view of
recent API traffic without adding a database write to every request.
"""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass
import re
from threading import Lock
import time
from typing import Any


WINDOW_SECONDS = 15 * 60
MAX_SAMPLES_PER_ROUTE = 60
MAX_ROUTE_KEYS = 200
MAX_PATH_LENGTH = 160

_UUID_RE = re.compile(
    r"(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b"
)
_EMAIL_SEGMENT_RE = re.compile(r"/[^/]*@[^/]*(?=/|$)")
_NUMERIC_SEGMENT_RE = re.compile(r"/\d+(?=/|$)")
_LONG_SEGMENT_RE = re.compile(r"/[^/]{32,}(?=/|$)")


@dataclass(frozen=True, slots=True)
class RequestSample:
    """The minimum safe data needed to aggregate a request."""

    duration_ms: float
    status_code: int
    observed_at: float


@dataclass(slots=True)
class RouteMetric:
    company_id: int | None
    method: str
    path: str
    samples: deque[RequestSample]


def normalize_path(path: str, route_template: str | None = None) -> str:
    """Return a bounded route label without query strings or common IDs."""

    candidate = route_template or path.split("?", 1)[0]
    candidate = candidate if candidate.startswith("/") else "/"
    if route_template is None:
        candidate = _UUID_RE.sub("{id}", candidate)
        candidate = _EMAIL_SEGMENT_RE.sub("/{id}", candidate)
        candidate = _NUMERIC_SEGMENT_RE.sub("/{id}", candidate)
        candidate = _LONG_SEGMENT_RE.sub("/{id}", candidate)
    return candidate[:MAX_PATH_LENGTH]


def _percentile(values: list[float], fraction: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, int(len(ordered) * fraction + 0.999999) - 1))
    return round(ordered[index], 2)


class HttpMetricsCollector:
    """Thread-safe bounded collector for recent API request aggregates."""

    def __init__(
        self,
        *,
        window_seconds: int = WINDOW_SECONDS,
        max_samples_per_route: int = MAX_SAMPLES_PER_ROUTE,
        max_route_keys: int = MAX_ROUTE_KEYS,
    ) -> None:
        self.window_seconds = window_seconds
        self.max_samples_per_route = max_samples_per_route
        self.max_route_keys = max_route_keys
        self._metrics: dict[tuple[int | None, str, str], RouteMetric] = {}
        self._lock = Lock()

    def record(
        self,
        *,
        company_id: int | None,
        method: str,
        path: str,
        status_code: int,
        duration_ms: float,
        route_template: str | None = None,
        observed_at: float | None = None,
    ) -> None:
        """Record only aggregate-safe request metadata."""

        if not path.startswith("/api/") or path.startswith("/api/v1/observability"):
            return

        now = observed_at if observed_at is not None else time.time()
        normalized_path = normalize_path(path, route_template)
        key = (company_id, method.upper()[:12], normalized_path)
        sample = RequestSample(
            duration_ms=max(0.0, round(float(duration_ms), 2)),
            status_code=max(100, int(status_code)),
            observed_at=now,
        )

        with self._lock:
            self._prune_locked(now)
            if key not in self._metrics and len(self._metrics) >= self.max_route_keys:
                oldest_key = min(
                    self._metrics,
                    key=lambda candidate: self._metrics[candidate].samples[-1].observed_at,
                )
                del self._metrics[oldest_key]

            metric = self._metrics.setdefault(
                key,
                RouteMetric(
                    company_id=company_id,
                    method=key[1],
                    path=normalized_path,
                    samples=deque(maxlen=self.max_samples_per_route),
                ),
            )
            metric.samples.append(sample)

    def snapshot(self, *, company_id: int, now: float | None = None) -> dict[str, Any]:
        """Return a JSON-safe snapshot for one company only."""

        current_time = now if now is not None else time.time()
        with self._lock:
            self._prune_locked(current_time)
            metrics = [
                metric
                for metric in self._metrics.values()
                if metric.company_id == company_id and metric.samples
            ]
            routes: list[dict[str, Any]] = []
            sampled_requests = 0
            sampled_errors = 0
            sampled_client_errors = 0

            for metric in metrics:
                samples = list(metric.samples)
                durations = [sample.duration_ms for sample in samples]
                errors = sum(sample.status_code >= 500 for sample in samples)
                client_errors = sum(400 <= sample.status_code < 500 for sample in samples)
                sampled_requests += len(samples)
                sampled_errors += errors
                sampled_client_errors += client_errors
                latest = samples[-1]
                routes.append(
                    {
                        "method": metric.method,
                        "path": metric.path,
                        "samples": len(samples),
                        "errors": errors,
                        "client_errors": client_errors,
                        "error_rate": round((errors / len(samples)) * 100, 2),
                        "p50_ms": _percentile(durations, 0.5),
                        "p95_ms": _percentile(durations, 0.95),
                        "last_status": latest.status_code,
                        "last_seen": latest.observed_at,
                    }
                )

        routes.sort(key=lambda route: (route["p95_ms"] or 0, route["errors"]), reverse=True)
        return {
            "generated_at": current_time,
            "window_seconds": self.window_seconds,
            "sample_limit_per_route": self.max_samples_per_route,
            "scope": "active_company",
            "storage": "process_local_memory",
            "sampled_requests": sampled_requests,
            "sampled_errors": sampled_errors,
            "sampled_client_errors": sampled_client_errors,
            "routes": routes,
        }

    def clear(self) -> None:
        """Clear the collector; useful for isolated tests and controlled resets."""

        with self._lock:
            self._metrics.clear()

    def _prune_locked(self, now: float) -> None:
        cutoff = now - self.window_seconds
        empty_keys: list[tuple[int | None, str, str]] = []
        for key, metric in self._metrics.items():
            while metric.samples and metric.samples[0].observed_at < cutoff:
                metric.samples.popleft()
            if not metric.samples:
                empty_keys.append(key)
        for key in empty_keys:
            del self._metrics[key]


http_metrics = HttpMetricsCollector()
