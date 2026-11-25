from datetime import date
from typing import Annotated, Any, Literal

import httpx
from mcp.server import MCPServer
from mcp.server.mcpserver.context import Context
from mcp.types import ToolAnnotations
from pydantic import Field

from app.modules.bot_query.constants import MAX_INVENTORY_ROWS
from app.modules.bot_query.page_contracts import (
    CorreiosStatus,
    IdempotencyKey,
    MarginScenario,
    PrepostagemID,
    PrepostagemInput,
    ProductProfileChanges,
    SKU,
    TrackingCode,
)

CompanySlug = Annotated[str, Field(max_length=120)]


def register_page_tools(
    server: MCPServer,
    config: Any,
    request_api: Any,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
) -> None:
    read_only = ToolAnnotations(
        read_only_hint=True,
        destructive_hint=False,
        idempotent_hint=True,
        open_world_hint=False,
    )
    external_read = read_only.model_copy(update={"open_world_hint": True})
    add = ToolAnnotations(
        read_only_hint=False,
        destructive_hint=False,
        idempotent_hint=True,
        open_world_hint=False,
    )

    async def read(
        ctx: Context, path: str, company_slug: str | None, **params: Any
    ) -> dict[str, Any]:
        return await request_api(
            config,
            ctx,
            "GET",
            f"/api/v1/bot-query{path}",
            params={key: value for key, value in params.items() if value is not None},
            transport=transport,
            company_slug=company_slug,
        )

    async def write(
        ctx: Context,
        method: str,
        path: str,
        company_slug: str | None,
        **payload: Any,
    ) -> dict[str, Any]:
        return await request_api(
            config,
            ctx,
            method,
            f"/api/v1/bot-query{path}",
            json_body=payload,
            transport=transport,
            require_write_scope=True,
            company_slug=company_slug,
        )

    @server.tool(
        name="pareto_sales_dashboard_get",
        description=(
            "Read /vendas KPIs, trends, products, channels and geographic performance "
            "for an inclusive date range of up to 366 days. Custom comparison requires both previous dates."
        ),
        structured_output=True,
        annotations=read_only,
    )
    async def pareto_sales_dashboard_get(
        ctx: Context,
        start_date: date,
        end_date: date,
        product_search: Annotated[str, Field(min_length=1, max_length=120)]
        | None = None,
        channels: Annotated[
            str,
            Field(
                min_length=1,
                max_length=400,
                description="Comma-separated channel names",
            ),
        ]
        | None = None,
        comparison: Literal["previous_period", "same_period_last_year", "custom"]
        | None = None,
        previous_start: date | None = None,
        previous_end: date | None = None,
        include_products: bool = True,
        include_goal: bool = False,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await read(
            ctx,
            "/sales/dashboard",
            company_slug,
            start_date=start_date.isoformat(),
            end_date=end_date.isoformat(),
            product_search=product_search,
            channels=channels,
            comparison=comparison,
            previous_start=previous_start.isoformat() if previous_start else None,
            previous_end=previous_end.isoformat() if previous_end else None,
            include_products=include_products,
            include_goal=include_goal,
        )

    @server.tool(
        name="pareto_sales_margin_simulate",
        description=(
            "Simulate /vendas/viabilidade-margem in BRL with company financial rules. "
            "Give either a unit price or a target margin percent, and either a SKU with a known "
            "cost or an explicit unit cost. Ads and other costs are totals for the whole volume."
        ),
        structured_output=True,
        annotations=read_only,
    )
    async def pareto_sales_margin_simulate(
        ctx: Context,
        scenario: MarginScenario,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await read(
            ctx, "/sales/margin/simulation", company_slug, **scenario.model_dump()
        )

    @server.tool(
        name="pareto_inventory_catalog_list",
        description=(
            "Search the /operacoes/inventario catalog by SKU, ERP material ID, product name or group. "
            "Returns stock quantity, reserved quantity, cost and product profiles. Refine search if has_more is true."
        ),
        structured_output=True,
        annotations=read_only,
    )
    async def pareto_inventory_catalog_list(
        ctx: Context,
        search: Annotated[str, Field(min_length=1, max_length=120)] | None = None,
        limit: Annotated[int, Field(ge=1, le=MAX_INVENTORY_ROWS)] = 50,
        include_hidden: bool = False,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await read(
            ctx,
            "/inventory/catalog",
            company_slug,
            search=search,
            limit=limit,
            include_hidden=include_hidden,
        )

    @server.tool(
        name="pareto_inventory_product_get",
        description="Read /operacoes/inventario product details, stock, costs, dimensions and profile by exact SKU or numeric ERP material ID.",
        structured_output=True,
        annotations=read_only,
    )
    async def pareto_inventory_product_get(
        ctx: Context,
        sku: SKU,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await read(ctx, "/inventory/product", company_slug, sku=sku)

    @server.tool(
        name="pareto_correios_prepostagens_list",
        description=(
            "List /operacoes/correios pre-shipments and posting deadlines for the company's Correios contract. "
            "Filter by object code, e-ticket, or status and reverse logistics. Page starts at 0. Requires operations.view."
        ),
        structured_output=True,
        annotations=external_read,
    )
    async def pareto_correios_prepostagens_list(
        ctx: Context,
        status: CorreiosStatus = "PREPOSTADO",
        codigo_objeto: TrackingCode | None = None,
        eticket: Annotated[str, Field(min_length=1, max_length=40)] | None = None,
        logistica_reversa: Literal["S", "N"] | None = None,
        page: Annotated[int, Field(ge=0)] = 0,
        size: Annotated[int, Field(ge=1, le=50)] = 20,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await read(
            ctx,
            "/correios/prepostagens",
            company_slug,
            status=status,
            codigo_objeto=codigo_objeto,
            eticket=eticket,
            logistica_reversa=logistica_reversa,
            page=page,
            size=size,
        )

    @server.tool(
        name="pareto_correios_tracking_get",
        description="Read /operacoes/correios tracking events and delivery estimate by Correios object code. Requires operations.view.",
        structured_output=True,
        annotations=external_read,
    )
    async def pareto_correios_tracking_get(
        ctx: Context,
        codigo_objeto: TrackingCode,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await read(
            ctx, "/correios/tracking", company_slug, codigo_objeto=codigo_objeto
        )

    @server.tool(
        name="pareto_correios_embalagens_list",
        description="List /operacoes/correios packaging presets, dimensions and weights. Requires operations.view.",
        structured_output=True,
        annotations=read_only,
    )
    async def pareto_correios_embalagens_list(
        ctx: Context,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await read(ctx, "/correios/embalagens", company_slug)

    @server.tool(
        name="pareto_inventory_product_update",
        description=(
            "Edit supplied fields of an existing /operacoes/inventario product profile by SKU or material ID. "
            "Omitted fields are preserved. Requires inventory.update."
        ),
        structured_output=True,
        annotations=add.model_copy(update={"destructive_hint": True}),
    )
    async def pareto_inventory_product_update(
        ctx: Context,
        sku: SKU,
        changes: ProductProfileChanges,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await write(
            ctx,
            "PATCH",
            "/inventory/product",
            company_slug,
            sku=sku,
            changes=changes.model_dump(mode="json", exclude_unset=True),
        )

    @server.tool(
        name="pareto_inventory_stock_entry_create",
        description=(
            "Register a manual entry in Pareto stock and recalculate weighted unit cost. "
            "Requires inventory.update. Generate a unique idempotency key per intended entry and reuse it if retrying."
        ),
        structured_output=True,
        annotations=add,
    )
    async def pareto_inventory_stock_entry_create(
        ctx: Context,
        sku: SKU,
        quantity: Annotated[float, Field(gt=0, allow_inf_nan=False)],
        unit_cost: Annotated[
            float, Field(ge=0, lt=10_000_000_000, allow_inf_nan=False)
        ],
        idempotency_key: IdempotencyKey,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await write(
            ctx,
            "POST",
            "/inventory/movements",
            company_slug,
            sku=sku,
            quantity=quantity,
            unit_cost=unit_cost,
            idempotency_key=idempotency_key,
        )

    @server.tool(
        name="pareto_correios_prepostagem_create",
        description=(
            "Issue a forward or reverse pre-shipment through the company's Correios contract. Requires operations.manage. "
            "Generate a unique idempotency key per shipment and reuse it if retrying. If locked, verify the outcome in Correios before resending."
        ),
        structured_output=True,
        annotations=add.model_copy(update={"open_world_hint": True}),
    )
    async def pareto_correios_prepostagem_create(
        ctx: Context,
        payload: PrepostagemInput,
        idempotency_key: IdempotencyKey,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await write(
            ctx,
            "POST",
            "/correios/prepostagens",
            company_slug,
            payload=payload.model_dump(mode="json"),
            idempotency_key=idempotency_key,
        )

    @server.tool(
        name="pareto_correios_prepostagem_cancel",
        description=(
            "Request cancellation in Correios using the pre-shipment ID from pareto_correios_prepostagens_list. "
            "Requires operations.manage. Reuse the idempotency key if retrying and verify the outcome in Correios if locked."
        ),
        structured_output=True,
        annotations=add.model_copy(
            update={"destructive_hint": True, "open_world_hint": True}
        ),
    )
    async def pareto_correios_prepostagem_cancel(
        ctx: Context,
        prepostagem_id: PrepostagemID,
        idempotency_key: IdempotencyKey,
        company_slug: CompanySlug | None = None,
    ) -> dict[str, Any]:
        return await write(
            ctx,
            "POST",
            "/correios/prepostagens/cancel",
            company_slug,
            prepostagem_id=prepostagem_id,
            idempotency_key=idempotency_key,
        )
