"""Request correlation context for logs, Sentry and audit events."""

from __future__ import annotations

from contextvars import ContextVar
import os
import re
import time
import uuid

import structlog
from starlette.datastructures import Headers, MutableHeaders
from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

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


def _safe_route_label(request: Request) -> str:
    route = request.scope.get("route")
    route_template = getattr(route, "path", None)
    if route_template:
        return str(route_template)[:128]

    from app.modules.observability.metrics import normalize_path

    return normalize_path(request.url.path)[:128]


async def _record_access_denied(request: Request) -> None:
    """Persist a minimal 403 event without joining the failed request txn."""

    company = getattr(request.state, "company", None)
    user = getattr(request.state, "user", None)
    if not isinstance(company, dict) or company.get("id") is None:
        return
    if not isinstance(user, dict) or user.get("id") is None:
        return

    try:
        from app.core.database import async_session_factory
        from app.modules.audit.service import record_audit_event

        route_label = _safe_route_label(request)
        async with async_session_factory() as session:
            record_audit_event(
                session,
                company_id=int(company["id"]),
                actor_type="user",
                actor_id=str(user["id"]),
                actor_name_snapshot=user.get("name"),
                action="security.access_denied",
                entity_type="route",
                entity_id=route_label,
                entity_label_snapshot=route_label,
                outcome="denied",
                reason="HTTP 403",
                metadata={
                    "method": request.method,
                    "status_code": 403,
                },
                source_client="web",
                request_id=getattr(request.state, "request_id", None),
                deployment_sha=getattr(request.state, "deployment_sha", None),
            )
            await session.commit()
    except Exception:
        # A failed audit write must never turn an authorization denial into a
        # 500 or hide the original response from the caller.
        logger.exception(
            "audit.access_denied_record_failed",
            path=_safe_route_label(request),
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


class RequestContextMiddleware:
    """Bind safe request metadata to structlog and expose a response id (pure ASGI)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        request_id = resolve_request_id(
            headers.get("rndr-id") or headers.get("x-request-id")
        )
        state = scope.setdefault("state", {})
        deployment_sha = _deployment_sha()
        state["request_id"] = request_id
        state["deployment_sha"] = deployment_sha
        context_token = set_request_context(request_id, deployment_sha)
        started = time.perf_counter()
        status_code = 500
        method = scope.get("method", "GET")
        path = scope.get("path", "/")

        if sentry_sdk:
            sentry_sdk.set_tag("request_id", request_id)
            if deployment_sha:
                sentry_sdk.set_tag("deployment_sha", deployment_sha)

        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(
            request_id=request_id,
            method=method,
            path=path,
            **({"deployment_sha": deployment_sha} if deployment_sha else {}),
        )

        async def send_wrapper(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                mutable_headers = MutableHeaders(scope=message)
                mutable_headers.setdefault("X-Request-ID", request_id)
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
            if status_code == 403:
                await _record_access_denied(Request(scope))
        except Exception:
            logger.exception(
                "api.request_failed",
                duration_ms=round((time.perf_counter() - started) * 1000, 2),
            )
            raise
        finally:
            user = state.get("user") if isinstance(state, dict) else None
            actor_id = user.get("id") if isinstance(user, dict) else None
            logger.info(
                "api.request_completed",
                status_code=status_code,
                duration_ms=round((time.perf_counter() - started) * 1000, 2),
                **({"actor_id": str(actor_id)} if actor_id else {}),
            )
            structlog.contextvars.clear_contextvars()
            reset_request_context(context_token)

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
            if response.status_code == 403:
                await _record_access_denied(request)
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
