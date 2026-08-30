"""Request correlation context for logs, Sentry and audit events."""

from __future__ import annotations

from contextvars import ContextVar
import os
import re
import time
import uuid

import structlog
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

try:
    import sentry_sdk
except ImportError:  # pragma: no cover - Sentry is optional in local development
    sentry_sdk = None


_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._:-]{1,128}$")
_DEPLOYMENT_SHA_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
logger = structlog.get_logger(__name__)
_request_context: ContextVar[dict[str, str | None] | None] = ContextVar(
    "pareto_request_context",
    default=None,
)


def resolve_request_id(candidate: str | None) -> str:
    """Accept a safe upstream correlation id or generate one locally."""

    if candidate and _REQUEST_ID_RE.fullmatch(candidate):
        return candidate
    return str(uuid.uuid4())


def get_request_context() -> dict[str, str | None]:
    """Return correlation values for services running inside the request."""

    return dict(_request_context.get() or {})


def set_request_context(request_id: str, deployment_sha: str | None):
    return _request_context.set(
        {"request_id": request_id, "deployment_sha": deployment_sha}
    )


def reset_request_context(token) -> None:
    _request_context.reset(token)


def _deployment_sha() -> str | None:
    for name in ("RENDER_GIT_COMMIT", "GITHUB_SHA", "DEPLOYMENT_SHA"):
        value = os.getenv(name)
        if value and _DEPLOYMENT_SHA_RE.fullmatch(value):
            return value
    return None


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Bind safe request metadata to structlog and expose a response id."""

    async def dispatch(self, request: Request, call_next):
        request_id = resolve_request_id(
            request.headers.get("Rndr-Id") or request.headers.get("X-Request-ID")
        )
        request.state.request_id = request_id
        request.state.deployment_sha = deployment_sha = _deployment_sha()
        context_token = set_request_context(request_id, deployment_sha)
        started = time.perf_counter()
        response = None

        if sentry_sdk:
            sentry_sdk.set_tag("request_id", request_id)
            if deployment_sha:
                sentry_sdk.set_tag("deployment_sha", deployment_sha)

        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(
            request_id=request_id,
            method=request.method,
            path=request.url.path,
            **({"deployment_sha": deployment_sha} if deployment_sha else {}),
        )

        try:
            response = await call_next(request)
            response.headers.setdefault("X-Request-ID", request_id)
            return response
        except Exception:
            logger.exception(
                "api.request_failed",
                duration_ms=round((time.perf_counter() - started) * 1000, 2),
            )
            raise
        finally:
            user = getattr(request.state, "user", None)
            actor_id = user.get("id") if isinstance(user, dict) else None
            logger.info(
                "api.request_completed",
                status_code=response.status_code if response is not None else 500,
                duration_ms=round((time.perf_counter() - started) * 1000, 2),
                **({"actor_id": str(actor_id)} if actor_id else {}),
            )
            structlog.contextvars.clear_contextvars()
            reset_request_context(context_token)
