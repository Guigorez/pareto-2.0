from __future__ import annotations

from datetime import date
from typing import Annotated, Any

import httpx
from mcp.server import MCPServer
from mcp.server.mcpserver.context import Context
from mcp.types import ToolAnnotations
from pydantic import Field

from app.modules.bot_query.constants import MAX_PERIOD_DAYS

def register_marketing_tools(
    server: MCPServer,
    config: Any,
    request_api: Any,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
) -> None:
    _request_api = request_api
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

    @server.tool(
        name="pareto_marketing_excel_export",
        description="Generate the /marketing ADS Excel workbook (.xlsx) with tabs Geral, Shopee, Mercado Livre, TikTok, Mês - Por Canal, and Mês - Por Produto (always including current month totals independent of selected day). Returns a clean .xlsx download_url (no auth header required, valid 15 min, ready to attach/send as a document or share as a link) plus compact period_summary and current_month_summary metrics (totals and by-channel ACOS/TACOS) so the bot does not need to parse binary .xlsx.",
        structured_output=True,
        annotations=ToolAnnotations(
            read_only_hint=True,
            destructive_hint=False,
            idempotent_hint=True,
            open_world_hint=False,
        ),
    )
    async def pareto_marketing_excel_export(
        ctx: Context,
        start_date: date | None = None,
        end_date: date | None = None,
        product_sku: Annotated[str, Field(max_length=120)] | None = None,
        channel: Annotated[str, Field(max_length=80)] | None = None,
        include_base64: bool = False,
        company_slug: Annotated[str, Field(max_length=120)] | None = None,
    ) -> dict[str, Any]:
        resolved_start = start_date or date.today()
        resolved_end = end_date or resolved_start
        if resolved_start > resolved_end or (resolved_end - resolved_start).days >= MAX_PERIOD_DAYS:
            return {"error": "Invalid date period", "error_code": "validation_error"}
        params: dict[str, Any] = {
            "start_date": resolved_start.isoformat(),
            "end_date": resolved_end.isoformat(),
            "response_format": "base64",
            "include_base64": str(include_base64).lower(),
        }
        if product_sku is not None:
            params["product_sku"] = product_sku
        if channel is not None:
            params["channel"] = channel
        return await _request_api(
            config,
            ctx,
            "GET",
            "/api/v1/bot-query/marketing/export-excel",
            params=params,
            transport=transport,
            company_slug=company_slug,
        )

