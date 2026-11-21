from __future__ import annotations

from typing import Annotated, Any

import httpx
from mcp.server import MCPServer
from mcp.server.mcpserver.context import Context
from mcp.types import ToolAnnotations
from pydantic import Field

from app.modules.bot_query.constants import MAX_LIST_ROWS

def register_luneta_tools(
    server: MCPServer,
    config: Any,
    request_api: Any,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
) -> None:
    _request_api = request_api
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

