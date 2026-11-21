from __future__ import annotations

from datetime import date
from typing import Annotated, Any
from urllib.parse import quote

import httpx
from mcp.server import MCPServer
from mcp.server.mcpserver.context import Context
from mcp.types import ToolAnnotations
from pydantic import Field

from app.modules.bot_query.constants import MAX_INVENTORY_ROWS, MAX_LIST_ROWS, MAX_PERIOD_DAYS

def register_core_tools(
    server: MCPServer,
    config: Any,
    request_api: Any,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
) -> None:
    _request_api = request_api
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

