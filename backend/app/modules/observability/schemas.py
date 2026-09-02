"""Response contracts for the technical console's server metrics."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ObservabilityRoute(BaseModel):
    model_config = ConfigDict(extra="forbid")

    method: str
    path: str
    samples: int
    errors: int
    client_errors: int
    error_rate: float
    p50_ms: float | None
    p95_ms: float | None
    last_status: int
    last_seen: datetime


class ObservabilityOverview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    generated_at: datetime
    window_seconds: int
    sample_limit_per_route: int
    scope: str
    storage: str
    sampled_requests: int
    sampled_errors: int
    sampled_client_errors: int
    routes: list[ObservabilityRoute]
