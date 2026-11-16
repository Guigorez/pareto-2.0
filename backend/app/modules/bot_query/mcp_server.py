"""Local stdio MCP adapter for the authenticated bot-query API."""

from __future__ import annotations

import asyncio
import ipaddress
import os
from dataclasses import dataclass
from datetime import date
from typing import Annotated, Any
from urllib.parse import quote, urlsplit

import httpx
from mcp.server import MCPServer
from mcp.server.mcpserver.context import Context
from mcp.types import ToolAnnotations
from pydantic import Field

from app.modules.bot_query.constants import MAX_INVENTORY_ROWS, MAX_LIST_ROWS, MAX_PERIOD_DAYS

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


def _create_server(
    config: MCPConfig,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
    server: MCPServer | None = None,
) -> MCPServer:
    """Create the API adapter. `transport` supports in-memory tests."""
    server = server or MCPServer(name="Pareto bot query", version="1.0.0")

    @server.tool(
        name="pareto_companies_list",
        description="List Pareto companies authorized for the authenticated user.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_companies_list(ctx: Context) -> dict[str, Any]:
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query/companies",
            transport=transport,
            require_company=False,
        )

    @server.tool(
        name="pareto_query",
        description="Read sales, advertising, and inventory metrics for a Pareto company.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_query(
        ctx: Context,
        start_date: date,
        end_date: date,
        channel: Annotated[str, Field(max_length=80)] | None = None,
        sku: Annotated[str, Field(max_length=120)] | None = None,
        inventory_limit: Annotated[int, Field(ge=1, le=MAX_INVENTORY_ROWS)] = MAX_INVENTORY_ROWS,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        if start_date > end_date or (end_date - start_date).days >= MAX_PERIOD_DAYS:
            return {"error": "Invalid date period"}
        if channel is not None and (not channel.strip() or len(channel) > 80):
            return {"error": "Invalid channel"}
        if sku is not None and (not sku.strip() or len(sku) > 120):
            return {"error": "Invalid SKU"}
        if not 1 <= inventory_limit <= MAX_INVENTORY_ROWS:
            return {"error": "Invalid inventory limit"}

        params: dict[str, Any] = {
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "inventory_limit": inventory_limit,
        }
        if channel is not None:
            params["channel"] = channel
        if sku is not None:
            params["sku"] = sku
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query",
            params=params,
            transport=transport,
            legacy_generic_error=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_tasks_list",
        description="List tasks visible to the authenticated user in the configured company.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_tasks_list(
        ctx: Context,
        status: Annotated[str, Field(max_length=32)] | None = None,
        priority: Annotated[str, Field(max_length=32)] | None = None,
        due_date: date | None = None,
        scope: Annotated[str, Field(max_length=24)] | None = None,
        team_id: Annotated[str, Field(max_length=64)] | None = None,
        limit: Annotated[int, Field(ge=1, le=MAX_LIST_ROWS)] = 50,
        include_checklist: bool = False,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {
            "limit": limit,
            "include_checklist": include_checklist,
        }
        if status is not None:
            params["status"] = status
        if priority is not None:
            params["priority"] = priority
        if due_date is not None:
            params["due_date"] = due_date.isoformat()
        if scope is not None:
            params["scope"] = scope
        if team_id is not None:
            params["team_id"] = team_id
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query/tasks",
            params=params,
            transport=transport,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_cases_list",
        description="List operational cases in the configured or selected company.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_cases_list(
        ctx: Context,
        status: Annotated[str, Field(max_length=32)] | None = None,
        category: Annotated[str, Field(max_length=64)] | None = None,
        limit: Annotated[int, Field(ge=1, le=MAX_LIST_ROWS)] = 50,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {"limit": limit}
        if status is not None:
            params["status"] = status
        if category is not None:
            params["category"] = category
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query/cases",
            params=params,
            transport=transport,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_task_create",
        description="Create a task in Pareto, optionally assigning company members and submitting for human approval.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=False,
            open_world_hint=False,
        ),
    )
    async def pareto_task_create(
        ctx: Context,
        title: Annotated[str, Field(min_length=1, max_length=255)],
        description: Annotated[str, Field(max_length=5000)] | None = None,
        status: Annotated[str, Field(max_length=32)] = "todo",
        priority: Annotated[str, Field(max_length=32)] = "medium",
        due_date: date | None = None,
        project: Annotated[str, Field(max_length=100)] | None = None,
        visibility_scope: Annotated[str, Field(max_length=24)] = "general",
        team_id: Annotated[str, Field(max_length=64)] | None = None,
        tags: list[str] | None = None,
        assignee_ids: list[str] | None = None,
        checklist_items: list[str] | None = None,
        requires_evidence: bool = False,
        submit_for_approval: bool = False,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        if not title.strip():
            return {"error": "Invalid task title", "error_code": "validation_error"}
        body: dict[str, Any] = {
            "title": title.strip(),
            "status": status,
            "priority": priority,
            "visibility_scope": visibility_scope,
            "requires_evidence": requires_evidence,
            "submit_for_approval": submit_for_approval,
        }
        if description is not None:
            body["description"] = description
        if due_date is not None:
            body["due_date"] = due_date.isoformat()
        if project is not None:
            body["project"] = project
        if team_id is not None:
            body["team_id"] = team_id
        if tags is not None:
            body["tags"] = tags
        if assignee_ids is not None:
            body["assignee_ids"] = assignee_ids
        if checklist_items is not None:
            body["checklist_items"] = checklist_items
        return await _request_api(
            config,
            ctx,
            "POST",
            "/api/v1/bot-query/tasks",
            json_body=body,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_task_update",
        description="Update a task's fields, assignees, status, or append a timestamped MCP progress comment.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=False,
            open_world_hint=False,
        ),
    )
    async def pareto_task_update(
        ctx: Context,
        task_id: Annotated[int, Field(ge=1)],
        title: Annotated[str, Field(max_length=255)] | None = None,
        description: Annotated[str, Field(max_length=5000)] | None = None,
        status: Annotated[str, Field(max_length=32)] | None = None,
        priority: Annotated[str, Field(max_length=32)] | None = None,
        due_date: date | None = None,
        tags: list[str] | None = None,
        assignee_ids: list[str] | None = None,
        comment: Annotated[str, Field(max_length=2000)] | None = None,
        expected_version: Annotated[int, Field(ge=1)] | None = None,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {}
        if title is not None:
            body["title"] = title
        if description is not None:
            body["description"] = description
        if status is not None:
            body["status"] = status
        if priority is not None:
            body["priority"] = priority
        if due_date is not None:
            body["due_date"] = due_date.isoformat()
        if tags is not None:
            body["tags"] = tags
        if assignee_ids is not None:
            body["assignee_ids"] = assignee_ids
        if comment is not None:
            body["comment"] = comment
        if expected_version is not None:
            body["expected_version"] = expected_version
        if not body:
            return {"error": "No update fields provided", "error_code": "validation_error"}
        return await _request_api(
            config,
            ctx,
            "PATCH",
            f"/api/v1/bot-query/tasks/{task_id}",
            json_body=body,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_task_register_evidence_and_review",
        description="Register factual evidence on a task and optionally submit it for human supervisory approval.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=False,
            open_world_hint=False,
        ),
    )
    async def pareto_task_register_evidence_and_review(
        ctx: Context,
        task_id: Annotated[int, Field(ge=1)],
        evidence_text: Annotated[str, Field(max_length=2000)] | None = None,
        evidence_url: Annotated[str, Field(max_length=500)] | None = None,
        evidence_protocol: Annotated[str, Field(max_length=100)] | None = None,
        submit_for_review: bool = False,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"submit_for_review": submit_for_review}
        if evidence_text is not None:
            body["evidence_text"] = evidence_text
        if evidence_url is not None:
            body["evidence_url"] = evidence_url
        if evidence_protocol is not None:
            body["evidence_protocol"] = evidence_protocol
        return await _request_api(
            config,
            ctx,
            "POST",
            f"/api/v1/bot-query/tasks/{task_id}/evidence-review",
            json_body=body,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_case_open_or_update",
        description="Open or update a deduplicated operational case and its linked Kanban task (HITL when proposed).",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_case_open_or_update(
        ctx: Context,
        category: Annotated[str, Field(min_length=1, max_length=64)],
        cause_identifier: Annotated[str, Field(min_length=1, max_length=128)],
        title: Annotated[str, Field(min_length=1, max_length=255)],
        description: Annotated[str, Field(min_length=1, max_length=5000)],
        severity: Annotated[str, Field(max_length=32)] = "MEDIUM",
        status: Annotated[str, Field(max_length=32)] = "OPEN",
        affected_skus: list[str] | None = None,
        submit_task_for_approval: bool = False,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {
            "category": category,
            "cause_identifier": cause_identifier,
            "title": title,
            "description": description,
            "severity": severity,
            "status": status,
            "submit_task_for_approval": submit_task_for_approval,
        }
        if affected_skus is not None:
            body["affected_skus"] = affected_skus
        return await _request_api(
            config,
            ctx,
            "POST",
            "/api/v1/bot-query/cases",
            json_body=body,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_case_resolve",
        description="Resolve an operational case with factual evidence unless its linked task is pending human approval.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=False,
            open_world_hint=False,
        ),
    )
    async def pareto_case_resolve(
        ctx: Context,
        case_id: Annotated[str, Field(min_length=1, max_length=128)],
        resolution_evidence: Annotated[str, Field(min_length=5, max_length=5000)],
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        clean_case_id = case_id.strip()
        if not clean_case_id or "/" in clean_case_id or "\\" in clean_case_id or ".." in clean_case_id:
            return {"error": "Invalid case_id", "error_code": "validation_error"}
        return await _request_api(
            config,
            ctx,
            "POST",
            f"/api/v1/bot-query/cases/{quote(clean_case_id, safe='')}/resolve",
            json_body={"resolution_evidence": resolution_evidence},
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_luneta_cycles_list",
        description="List monthly sales goal cycles (/vendas/luneta) with target and actual revenue for the authorized company.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_luneta_cycles_list(
        ctx: Context,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query/luneta/cycles",
            transport=transport,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_luneta_period_get",
        description="Read /vendas/luneta goals, weekly periods, SKU performance, progress, and tactical AI insights for a month.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_luneta_period_get(
        ctx: Context,
        year: Annotated[int, Field(ge=2020, le=2100)],
        month: Annotated[int, Field(ge=1, le=12)],
        sku: Annotated[str, Field(max_length=120)] | None = None,
        include_context: bool = False,
        include_ai_insights: bool = True,
        include_sop_preview: bool = False,
        sheet_id: Annotated[int, Field(ge=1)] | None = None,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        params: dict[str, str] = {
            "include_context": str(include_context).lower(),
            "include_ai_insights": str(include_ai_insights).lower(),
            "include_sop_preview": str(include_sop_preview).lower(),
        }
        if sku is not None:
            params["sku"] = sku
        if sheet_id is not None:
            params["sheet_id"] = str(sheet_id)
        return await _request_api(
            config,
            ctx,
            "GET",
            f"/api/v1/bot-query/luneta/{year}/{month}",
            params=params,
            transport=transport,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_luneta_logs_list",
        description="List activity logs (price, volume, and note changes) for a /vendas/luneta monthly cycle.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_luneta_logs_list(
        ctx: Context,
        year: Annotated[int, Field(ge=2020, le=2100)],
        month: Annotated[int, Field(ge=1, le=12)],
        sku: Annotated[str, Field(max_length=120)] | None = None,
        limit: Annotated[int, Field(ge=1, le=MAX_LIST_ROWS)] = 50,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        params: dict[str, str] = {"limit": str(limit)}
        if sku is not None:
            params["sku"] = sku
        return await _request_api(
            config,
            ctx,
            "GET",
            f"/api/v1/bot-query/luneta/{year}/{month}/logs",
            params=params,
            transport=transport,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_luneta_goal_save",
        description="Create or replace monthly /vendas/luneta product goals (product_code, product_name, target_volume, weekly_config [{period, volume, price}]) and audit logs.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_luneta_goal_save(
        ctx: Context,
        year: Annotated[int, Field(ge=2020, le=2100)],
        month: Annotated[int, Field(ge=1, le=12)],
        products: list[dict[str, Any]],
        status: Annotated[str, Field(max_length=32)] = "draft",
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        return await _request_api(
            config,
            ctx,
            "POST",
            f"/api/v1/bot-query/luneta/{year}/{month}",
            json_body={"status": status, "products": products},
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_luneta_log_create",
        description="Create a manual note or change entry in /vendas/luneta activity logs for a monthly cycle.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=False,
            open_world_hint=False,
        ),
    )
    async def pareto_luneta_log_create(
        ctx: Context,
        year: Annotated[int, Field(ge=2020, le=2100)],
        month: Annotated[int, Field(ge=1, le=12)],
        description: Annotated[str, Field(min_length=1, max_length=2000)],
        action_type: Annotated[str, Field(min_length=1, max_length=64)] = "note",
        sku: Annotated[str, Field(max_length=120)] | None = None,
        product_name: Annotated[str, Field(max_length=255)] | None = None,
        week_number: Annotated[int, Field(ge=1, le=53)] | None = None,
        old_value: Annotated[str, Field(max_length=255)] | None = None,
        new_value: Annotated[str, Field(max_length=255)] | None = None,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {
            "description": description,
            "action_type": action_type,
        }
        if sku is not None:
            body["sku"] = sku
        if product_name is not None:
            body["product_name"] = product_name
        if week_number is not None:
            body["week_number"] = week_number
        if old_value is not None:
            body["old_value"] = old_value
        if new_value is not None:
            body["new_value"] = new_value
        return await _request_api(
            config,
            ctx,
            "POST",
            f"/api/v1/bot-query/luneta/{year}/{month}/logs",
            json_body=body,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_marketing_dashboard_get",
        description="Read /marketing Central de ADS KPIs (ERP-anchored Receita Ads, ACOS, TACOS, ROAS, CPA, margins, budget vs realized), channel breakdown, product totals, and optional period comparison.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_marketing_dashboard_get(
        ctx: Context,
        start_date: date,
        end_date: date,
        compare_start_date: date | None = None,
        compare_end_date: date | None = None,
        channel: Annotated[str, Field(max_length=80)] | None = None,
        product_sku: Annotated[str, Field(max_length=120)] | None = None,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        if start_date > end_date or (end_date - start_date).days >= MAX_PERIOD_DAYS:
            return {"error": "Invalid date period", "error_code": "validation_error"}
        params: dict[str, Any] = {
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
        }
        if compare_start_date is not None:
            params["compare_start_date"] = compare_start_date.isoformat()
        if compare_end_date is not None:
            params["compare_end_date"] = compare_end_date.isoformat()
        if channel is not None:
            params["channel"] = channel
        if product_sku is not None:
            params["product_sku"] = product_sku
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query/marketing/dashboard",
            params=params,
            transport=transport,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_marketing_grid_get",
        description="Read the /marketing weekly/daily product performance table consolidated by 127V/220V groups and marketplace (budget, spent, Receita Ads ERP, platform GMV, orders, impressions, clicks, ACOS, TACOS).",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_marketing_grid_get(
        ctx: Context,
        start_date: date,
        end_date: date,
        product_sku: Annotated[str, Field(max_length=120)] | None = None,
        channel: Annotated[str, Field(max_length=80)] | None = None,
        include_daily: bool = True,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        if start_date > end_date or (end_date - start_date).days >= MAX_PERIOD_DAYS:
            return {"error": "Invalid date period", "error_code": "validation_error"}
        params: dict[str, Any] = {
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "include_daily": str(include_daily).lower(),
        }
        if product_sku is not None:
            params["product_sku"] = product_sku
        if channel is not None:
            params["channel"] = channel
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query/marketing/grid",
            params=params,
            transport=transport,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_marketing_groups_list",
        description="List ADS product groups (127V/220V consolidations and campaign groups) with member SKUs and Shopee/TikTok IDs.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_marketing_groups_list(
        ctx: Context,
        channel: Annotated[str, Field(max_length=80)] | None = None,
        status: Annotated[str, Field(max_length=32)] | None = None,
        include_items: bool = True,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {"include_items": str(include_items).lower()}
        if channel is not None:
            params["channel"] = channel
        if status is not None:
            params["status"] = status
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query/marketing/groups",
            params=params,
            transport=transport,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_marketing_guidance_get",
        description="Read operational ADS guidance (stockout gaps, gates, recommendations), cancellation safety profiles, and optional daily snapshots for /marketing SKUs.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_marketing_guidance_get(
        ctx: Context,
        sku: Annotated[str, Field(max_length=120)] | None = None,
        channel: Annotated[str, Field(max_length=80)] = "geral",
        period: Annotated[str, Field(max_length=16)] | None = None,
        include_safety_profiles: bool = True,
        window_days: Annotated[int, Field(ge=7, le=365)] = 90,
        include_daily_snapshots: bool = False,
        start_date: date | None = None,
        end_date: date | None = None,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {
            "channel": channel,
            "include_safety_profiles": str(include_safety_profiles).lower(),
            "window_days": window_days,
            "include_daily_snapshots": str(include_daily_snapshots).lower(),
        }
        if sku is not None:
            params["sku"] = sku
        if period is not None:
            params["period"] = period
        if start_date is not None:
            params["start_date"] = start_date.isoformat()
        if end_date is not None:
            params["end_date"] = end_date.isoformat()
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query/marketing/guidance",
            params=params,
            transport=transport,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_marketing_spend_upsert",
        description="Create or update /marketing ADS budget planning and daily/weekly entries (respects import_managed spreadsheet locks).",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_marketing_spend_upsert(
        ctx: Context,
        mode: Annotated[str, Field(max_length=16)] = "daily",
        entries: list[dict[str, Any]] | None = None,
        weekly_entry: dict[str, Any] | None = None,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"mode": mode}
        if entries is not None:
            body["entries"] = entries
        if weekly_entry is not None:
            body["weekly_entry"] = weekly_entry
        return await _request_api(
            config,
            ctx,
            "POST",
            "/api/v1/bot-query/marketing/spend",
            json_body=body,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_marketing_spend_delete",
        description="Delete a single AdSpend entry (by spend_id) or a week of entries (by product_sku, channel, week_start_date). Protects import_managed records unless confirm_import_managed=True.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=True,
            idempotent_hint=False,
            open_world_hint=False,
        ),
    )
    async def pareto_marketing_spend_delete(
        ctx: Context,
        spend_id: Annotated[int, Field(ge=1)] | None = None,
        product_sku: Annotated[str, Field(max_length=120)] | None = None,
        channel: Annotated[str, Field(max_length=80)] | None = None,
        week_start_date: date | None = None,
        ads_group_id: Annotated[int, Field(ge=1)] | None = None,
        confirm_import_managed: bool = False,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {"confirm_import_managed": str(confirm_import_managed).lower()}
        if spend_id is not None:
            params["spend_id"] = spend_id
        if product_sku is not None:
            params["product_sku"] = product_sku
        if channel is not None:
            params["channel"] = channel
        if week_start_date is not None:
            params["week_start_date"] = week_start_date.isoformat()
        if ads_group_id is not None:
            params["ads_group_id"] = ads_group_id
        return await _request_api(
            config,
            ctx,
            "DELETE",
            "/api/v1/bot-query/marketing/spend",
            params=params,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_marketing_group_manage",
        description="Manage 127V/220V ADS product groups and items (action: create_group, update_group, delete_group, add_item, update_item, delete_item).",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=False,
            open_world_hint=False,
        ),
    )
    async def pareto_marketing_group_manage(
        ctx: Context,
        action: Annotated[str, Field(max_length=32)],
        group_id: Annotated[int, Field(ge=1)] | None = None,
        item_id: Annotated[int, Field(ge=1)] | None = None,
        payload: dict[str, Any] | None = None,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"action": action}
        if group_id is not None:
            body["group_id"] = group_id
        if item_id is not None:
            body["item_id"] = item_id
        if payload is not None:
            body["payload"] = payload
        return await _request_api(
            config,
            ctx,
            "POST",
            "/api/v1/bot-query/marketing/groups",
            json_body=body,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_marketing_reprocess",
        description="Rebuild /marketing daily ADS snapshots and/or cancellation safety profiles for a date range.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=False,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_marketing_reprocess(
        ctx: Context,
        start_date: date | None = None,
        end_date: date | None = None,
        product_sku: Annotated[str, Field(max_length=120)] | None = None,
        channel: Annotated[str, Field(max_length=80)] | None = None,
        rebuild_snapshots: bool = True,
        rebuild_safety_profiles: bool = True,
        window_days: Annotated[int, Field(ge=7, le=365)] = 90,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {
            "rebuild_snapshots": rebuild_snapshots,
            "rebuild_safety_profiles": rebuild_safety_profiles,
            "window_days": window_days,
        }
        if start_date is not None:
            body["start_date"] = start_date.isoformat()
        if end_date is not None:
            body["end_date"] = end_date.isoformat()
        if product_sku is not None:
            body["product_sku"] = product_sku
        if channel is not None:
            body["channel"] = channel
        return await _request_api(
            config,
            ctx,
            "POST",
            "/api/v1/bot-query/marketing/reprocess",
            json_body=body,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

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
