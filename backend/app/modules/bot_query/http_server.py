"""Optional Streamable HTTP MCP entry point for Pareto bot-query."""

from __future__ import annotations

import ipaddress
import os
from urllib.parse import urlsplit

import httpx
from mcp.server.auth.routes import build_resource_metadata_url, create_protected_resource_routes
from mcp.server.transport_security import TransportSecuritySettings
from pydantic import AnyHttpUrl

from app.modules.bot_query.http_auth import ExplicitCompanySlugMiddleware
from app.modules.bot_query.mcp_server import create_http_server, validate_api_base_url

HTTP_ENABLED_ENV = "PARETO_MCP_HTTP_ENABLED"
API_BASE_URL_ENV = "PARETO_API_BASE_URL"
RESOURCE_URL_ENV = "PARETO_MCP_HTTP_RESOURCE_URL"
OAUTH_CLIENT_ID_ENV = "PARETO_MCP_OAUTH_CLIENT_ID"
ALLOW_DYNAMIC_CLIENTS_ENV = "PARETO_MCP_OAUTH_ALLOW_DYNAMIC_CLIENTS"
HOST_ENV = "PARETO_MCP_HTTP_HOST"
PORT_ENV = "PARETO_MCP_HTTP_PORT"


def _http_enabled() -> bool:
    return os.environ.get(HTTP_ENABLED_ENV, "").strip().lower() in {"1", "true", "yes"}


def _allow_dynamic_clients() -> bool:
    return os.environ.get(ALLOW_DYNAMIC_CLIENTS_ENV, "").strip().lower() in {"1", "true", "yes"}


def _is_loopback_host(host: str | None) -> bool:
    if not host:
        return False
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return host.lower() == "localhost"


def build_transport_security(resource_url: str) -> TransportSecuritySettings:
    parsed = urlsplit(resource_url.rstrip("/"))
    host = parsed.hostname or ""
    if _is_loopback_host(host):
        return TransportSecuritySettings(
            enable_dns_rebinding_protection=True,
            allowed_hosts=[
                "127.0.0.1",
                "localhost",
                "[::1]",
                "127.0.0.1:*",
                "localhost:*",
                "[::1]:*",
            ],
            allowed_origins=[
                "http://127.0.0.1:*",
                "http://localhost:*",
                "http://[::1]:*",
                "https://127.0.0.1:*",
                "https://localhost:*",
            ],
        )

    allowed_hosts = list(dict.fromkeys([parsed.netloc, host, f"{host}:*"]))
    allowed_origins = list(
        dict.fromkeys([f"{parsed.scheme}://{parsed.netloc}", f"{parsed.scheme}://{host}:*"])
    )
    return TransportSecuritySettings(
        enable_dns_rebinding_protection=True,
        allowed_hosts=allowed_hosts,
        allowed_origins=allowed_origins,
    )


def build_http_mcp_app(
    *,
    transport: httpx.AsyncBaseTransport | None = None,
    api_base_url: str | None = None,
    stateless_http: bool = True,
):
    """Build the authenticated Streamable HTTP MCP Starlette app."""
    if not _http_enabled():
        raise RuntimeError("Streamable HTTP MCP is disabled")
    expected_client_id = os.environ.get(OAUTH_CLIENT_ID_ENV, "").strip()
    allow_dynamic = _allow_dynamic_clients() or expected_client_id == "*"
    if not expected_client_id and not allow_dynamic:
        raise RuntimeError(f"Set {OAUTH_CLIENT_ID_ENV} to enable Streamable HTTP MCP")
    raw_api_url = (api_base_url or os.environ.get(API_BASE_URL_ENV, "")).strip()
    if not raw_api_url and transport is not None:
        raw_api_url = "http://127.0.0.1:8000"
    api_url = validate_api_base_url(raw_api_url)
    resource_url = os.environ.get(RESOURCE_URL_ENV, "").strip().rstrip("/")
    try:
        parsed = urlsplit(resource_url)
        host = parsed.hostname
        local_http = parsed.scheme == "http" and _is_loopback_host(host)
        valid_resource = (
            parsed.scheme == "https" or local_http
        ) and bool(host) and parsed.path == "/mcp" and not (
            parsed.username or parsed.password or parsed.query or parsed.fragment
        )
        parsed.port
        if not valid_resource:
            raise ValueError
    except (TypeError, ValueError):
        raise RuntimeError(f"Invalid {RESOURCE_URL_ENV} configuration") from None

    app = create_http_server(
        api_url,
        resource_url=resource_url,
        expected_client_id=expected_client_id,
        allow_dynamic_clients=allow_dynamic,
        transport=transport,
    ).streamable_http_app(
        streamable_http_path="/mcp",
        stateless_http=stateless_http,
        session_idle_timeout=1800,
        max_sessions=1000,
        transport_security=build_transport_security(resource_url),
    )

    from app.core.auth_middleware import CLERK_ISSUER

    metadata_path = urlsplit(str(build_resource_metadata_url(AnyHttpUrl(resource_url)))).path
    app.router.routes[:] = [
        route for route in app.router.routes if getattr(route, "path", None) != metadata_path
    ]
    app.router.routes.extend(
        create_protected_resource_routes(
            resource_url=AnyHttpUrl(resource_url),
            authorization_servers=[AnyHttpUrl(CLERK_ISSUER)],
            scopes_supported=["pareto:read", "pareto:write", "offline_access"],
        )
    )

    app.add_middleware(ExplicitCompanySlugMiddleware)
    return app


def create_http_app():
    """Build the standalone authenticated SDK app; its lifespan owns HTTP MCP sessions."""
    return build_http_mcp_app(stateless_http=True)


def main() -> None:
    if not _http_enabled():
        raise SystemExit("Set PARETO_MCP_HTTP_ENABLED=true to enable Streamable HTTP MCP")
    import uvicorn

    host = os.environ.get(HOST_ENV, "127.0.0.1").strip() or "127.0.0.1"
    try:
        port = int(os.environ.get(PORT_ENV, "8001"))
        if not 1 <= port <= 65535:
            raise ValueError
    except ValueError:
        raise SystemExit(f"Invalid {PORT_ENV} configuration") from None
    uvicorn.run(create_http_app(), host=host, port=port, log_level="error")


if __name__ == "__main__":
    main()
