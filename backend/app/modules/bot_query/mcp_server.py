"""Local stdio MCP adapter for the authenticated bot-query API."""

from __future__ import annotations

import asyncio
import ipaddress
import os
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

import httpx
from mcp.server import MCPServer
from mcp.server.mcpserver.context import Context


COMPANY_SLUG_ENV = "PARETO_MCP_COMPANY_SLUG"
BEARER_TOKEN_ENV = "PARETO_MCP_BEARER_TOKEN"
API_BASE_URL_ENV = "PARETO_API_BASE_URL"


@dataclass(frozen=True)
class MCPConfig:
    company_slug: str
    bearer_token: str
    api_base_url: str

    def __post_init__(self) -> None:
        object.__setattr__(self, "api_base_url", validate_api_base_url(self.api_base_url))


def validate_api_base_url(value: str) -> str:
    """Validate and normalize a trusted API origin without echoing its value."""
    try:
        if not isinstance(value, str) or not value or value != value.strip() or any(
            ord(char) < 32 for char in value
        ):
            raise ValueError
        parsed = urlsplit(value)
        if parsed.scheme not in {"https", "http"} or not parsed.hostname:
            raise ValueError
        if parsed.username is not None or parsed.password is not None:
            raise ValueError
        if "?" in value or "#" in value or parsed.query or parsed.fragment:
            raise ValueError
        if parsed.path not in {"", "/"}:
            raise ValueError
        # Accessing .port also validates malformed/out-of-range port syntax.
        parsed.port
        if parsed.scheme == "http":
            host = parsed.hostname
            try:
                is_loopback = ipaddress.ip_address(host).is_loopback
            except ValueError:
                is_loopback = host.lower() == "localhost"
            if not is_loopback:
                raise ValueError
        return value.rstrip("/")
    except (TypeError, ValueError):
        raise ValueError("Invalid PARETO_API_BASE_URL configuration") from None


def config_from_environment() -> MCPConfig:
    values = {
        BEARER_TOKEN_ENV: os.environ.get(BEARER_TOKEN_ENV, "").strip(),
        API_BASE_URL_ENV: os.environ.get(API_BASE_URL_ENV, "").strip(),
    }
    missing = [name for name, value in values.items() if not value]
    if missing:
        raise RuntimeError("Missing required MCP configuration: " + ", ".join(missing))
    return MCPConfig(
        company_slug=os.environ.get(COMPANY_SLUG_ENV, "").strip(),
        bearer_token=values[BEARER_TOKEN_ENV],
        api_base_url=validate_api_base_url(values[API_BASE_URL_ENV]),
    )


def _has_write_scope(ctx: Context) -> bool:
    try:
        request = ctx.request_context.request
    except Exception:
        return True
    if request is None:
        return True
    scope = getattr(request, "scope", None)
    auth = scope.get("auth") if isinstance(scope, dict) else None
    if auth is None:
        return True
    scopes = getattr(auth, "scopes", None)
    if scopes is None:
        return True
    return "pareto:write" in set(scopes)


def _status_error_code(status_code: int) -> str:
    return {
        400: "validation_error",
        401: "unauthorized",
        403: "forbidden",
        404: "not_found",
        409: "conflict",
        422: "validation_error",
        423: "locked",
    }.get(status_code, "api_error")


async def _perform_api_request(
    config: MCPConfig,
    bearer_token: str,
    method: str,
    path: str,
    *,
    company_slug: str = "",
    params: dict[str, Any] | None = None,
    json_body: dict[str, Any] | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
    legacy_generic_error: bool = False,
) -> dict[str, Any]:
    headers = {"Authorization": f"Bearer {bearer_token}"}
    if company_slug:
        headers["x-company-slug"] = company_slug
    try:
        if transport is not None:
            async with httpx.AsyncClient(
                base_url=config.api_base_url, transport=transport, timeout=30
            ) as client:
                response = await client.request(
                    method,
                    path,
                    params=params,
                    json=json_body,
                    headers=headers,
                )
        else:
            from app.core.http_client import get_http_client

            client = get_http_client()
            base = config.api_base_url.rstrip("/")
            target_url = f"{base}{path}" if path.startswith("/") else f"{base}/{path}"
            response = await client.request(
                method,
                target_url,
                params=params,
                json=json_body,
                headers=headers,
                timeout=30.0,
            )
    except Exception:
        return (
            {"error": "Pareto API request failed"}
            if legacy_generic_error
            else {"error": "Pareto API request failed", "error_code": "api_unreachable"}
        )
    if response.is_error:
        return (
            {"error": "Pareto API request failed"}
            if legacy_generic_error
            else {
                "error": "Pareto API request failed",
                "error_code": _status_error_code(response.status_code),
                "status_code": response.status_code,
            }
        )
    try:
        return response.json()
    except (ValueError, TypeError):
        return (
            {"error": "Pareto API request failed"}
            if legacy_generic_error
            else {"error": "Pareto API request failed", "error_code": "invalid_response"}
        )


async def _resolve_company_slug(
    config: MCPConfig,
    bearer_token: str,
    *,
    explicit_company_slug: str | None,
    header_company_slug: str,
    transport: httpx.AsyncBaseTransport | None,
    legacy_generic_error: bool,
) -> tuple[str | None, dict[str, Any] | None]:
    if explicit_company_slug is not None:
        cleaned = explicit_company_slug.strip()
        if not cleaned:
            return None, {"error": "Invalid company_slug", "error_code": "validation_error"}
        return cleaned, None
    if header_company_slug.strip():
        return header_company_slug.strip(), None
    if config.company_slug.strip():
        return config.company_slug.strip(), None

    payload = await _perform_api_request(
        config,
        bearer_token,
        "GET",
        "/api/v1/bot-query/companies",
        transport=transport,
        legacy_generic_error=legacy_generic_error,
    )
    if "error" in payload:
        return None, payload

    companies = payload.get("companies") or []
    if not companies:
        return None, {
            "error": "No authorized company found for this user",
            "error_code": "forbidden",
            "status_code": 403,
        }
    if len(companies) == 1:
        slug = str(companies[0].get("slug") or "").strip()
        if not slug:
            return None, {"error": "Pareto API request failed", "error_code": "invalid_response"}
        return slug, None
    return None, {
        "error": "Multiple authorized companies found; specify company_slug",
        "error_code": "company_selection_required",
        "available_companies": companies,
    }


async def _request_api(
    config: MCPConfig,
    ctx: Context,
    method: str,
    path: str,
    *,
    params: dict[str, Any] | None = None,
    json_body: dict[str, Any] | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
    require_write_scope: bool = False,
    legacy_generic_error: bool = False,
    company_slug: str | None = None,
    require_company: bool = True,
) -> dict[str, Any]:
    if require_write_scope and not _has_write_scope(ctx):
        return {
            "error": "Insufficient OAuth scope: pareto:write required",
            "error_code": "insufficient_scope",
        }

    bearer_token = config.bearer_token
    header_company_slug = ""
    request_headers = ctx.headers or {}
    if request_headers:
        authorization = request_headers.get("authorization", "")
        if not authorization.startswith("Bearer "):
            return (
                {"error": "Pareto API request failed"}
                if legacy_generic_error
                else {"error": "Pareto API request failed", "error_code": "unauthorized", "status_code": 401}
            )
        bearer_token = authorization[7:]
        header_company_slug = request_headers.get("x-company-slug", "")

    resolved_slug = ""
    if require_company:
        resolved_slug, error_payload = await _resolve_company_slug(
            config,
            bearer_token,
            explicit_company_slug=company_slug,
            header_company_slug=header_company_slug,
            transport=transport,
            legacy_generic_error=legacy_generic_error,
        )
        if error_payload is not None or not resolved_slug:
            return error_payload or {"error": "Pareto API request failed", "error_code": "invalid_response"}

    return await _perform_api_request(
        config,
        bearer_token,
        method,
        path,
        company_slug=resolved_slug,
        params=params,
        json_body=json_body,
        transport=transport,
        legacy_generic_error=legacy_generic_error,
    )


from app.modules.bot_query.mcp_tools import (
    register_core_tools,
    register_luneta_tools,
    register_marketing_tools,
    register_page_tools,
)


def _create_server(
    config: MCPConfig,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
    server: MCPServer | None = None,
) -> MCPServer:
    """Create the API adapter. `transport` supports in-memory tests."""
    server = server or MCPServer(name="Pareto bot query", version="1.0.0")
    register_core_tools(server, config, _request_api, transport=transport)
    register_luneta_tools(server, config, _request_api, transport=transport)
    register_marketing_tools(server, config, _request_api, transport=transport)
    register_page_tools(server, config, _request_api, transport=transport)
    return server

def create_server(
    config: MCPConfig, *, transport: httpx.AsyncBaseTransport | None = None
) -> MCPServer:
    """Create the existing stdio adapter with its fixed local credentials."""
    return _create_server(config, transport=transport)


def create_http_server(
    api_base_url: str,
    *,
    resource_url: str,
    expected_client_id: str = "",
    allow_dynamic_clients: bool = False,
    transport: httpx.AsyncBaseTransport | None = None,
) -> MCPServer:
    """Create a Streamable HTTP adapter that forwards each caller's OAuth token."""
    from app.core.auth_middleware import CLERK_ISSUER
    from app.modules.bot_query.http_auth import ClerkReadTokenVerifier
    from mcp.server.auth.settings import AuthSettings

    config = MCPConfig(company_slug="", bearer_token="", api_base_url=api_base_url)
    server = MCPServer(
        name="Pareto bot query",
        version="1.0.0",
        token_verifier=ClerkReadTokenVerifier(
            resource_url,
            expected_client_id,
            allow_dynamic_clients=allow_dynamic_clients,
        ),
        auth=AuthSettings(
            issuer_url=CLERK_ISSUER,
            resource_server_url=resource_url,
            required_scopes=["pareto:read"],
            validate_token_resource=True,
        ),
    )
    return _create_server(config, transport=transport, server=server)


def main() -> None:
    server = create_server(config_from_environment())
    asyncio.run(server.run_stdio_async())


if __name__ == "__main__":
    main()
