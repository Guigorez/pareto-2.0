from datetime import date

import pytest
from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from app.modules.inventory.models import Inventory
from app.modules.sales.models import AdSpend, Sale, SaleItem
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.bot_query.service import query_company


def test_mcp_configuration_fails_closed_without_credentials(monkeypatch):
    from app.modules.bot_query.mcp_server import (
        API_BASE_URL_ENV,
        BEARER_TOKEN_ENV,
        COMPANY_SLUG_ENV,
        config_from_environment,
    )

    for variable in (API_BASE_URL_ENV, BEARER_TOKEN_ENV, COMPANY_SLUG_ENV):
        monkeypatch.delenv(variable, raising=False)
    with pytest.raises(RuntimeError) as error:
        config_from_environment()
    message = str(error.value)
    assert API_BASE_URL_ENV in message
    assert BEARER_TOKEN_ENV in message
    assert COMPANY_SLUG_ENV not in message

    monkeypatch.setenv(API_BASE_URL_ENV, "http://127.0.0.1:8000")
    monkeypatch.setenv(BEARER_TOKEN_ENV, "synthetic-bearer")
    cfg = config_from_environment()
    assert cfg.company_slug == ""


def test_http_mcp_configuration_requires_expected_oauth_client_id(monkeypatch):
    from app.modules.bot_query.http_server import (
        API_BASE_URL_ENV, HTTP_ENABLED_ENV, OAUTH_CLIENT_ID_ENV, RESOURCE_URL_ENV,
        create_http_app,
    )

    monkeypatch.setenv(HTTP_ENABLED_ENV, "true")
    monkeypatch.setenv(API_BASE_URL_ENV, "http://127.0.0.1:8000")
    monkeypatch.setenv(RESOURCE_URL_ENV, "http://127.0.0.1:8001/mcp")
    for value in (None, "", "   "):
        if value is None:
            monkeypatch.delenv(OAUTH_CLIENT_ID_ENV, raising=False)
        else:
            monkeypatch.setenv(OAUTH_CLIENT_ID_ENV, value)
        with pytest.raises(RuntimeError, match=OAUTH_CLIENT_ID_ENV):
            create_http_app()


@pytest.mark.asyncio
async def test_clerk_verifier_accepts_only_expected_oauth_client_id(monkeypatch):
    import time
    from types import SimpleNamespace

    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa
    import app.core.auth_middleware as auth_middleware
    from app.modules.bot_query.http_auth import ClerkReadTokenVerifier

    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(auth_middleware, "_get_signing_key_resilient", lambda _token: SimpleNamespace(key=signing_key.public_key()))
    resource_url = "https://mcp.example.test/mcp"

    def make_token(client_id, *, aud=resource_url):
        claims = {
            "sub": "synthetic-user", "iss": auth_middleware.CLERK_ISSUER,
            "exp": int(time.time()) + 300,
            "client_id": client_id, "scope": "pareto:read",
        }
        if aud is not None:
            claims["aud"] = aud
        return jwt.encode(claims, signing_key, algorithm="RS256")

    verifier = ClerkReadTokenVerifier(resource_url, "synthetic-expected-client")
    accepted = await verifier.verify_token(make_token("synthetic-expected-client"))
    accepted_no_aud = await verifier.verify_token(make_token("synthetic-expected-client", aud=None))
    accepted_client_aud = await verifier.verify_token(
        make_token("synthetic-expected-client", aud="synthetic-expected-client")
    )
    rejected = await verifier.verify_token(make_token("synthetic-other-client"))
    rejected_aud = await verifier.verify_token(
        make_token("synthetic-expected-client", aud="https://other.example.test/mcp")
    )
    assert accepted is not None
    assert accepted.client_id == "synthetic-expected-client"
    assert accepted_no_aud is not None
    assert accepted_client_aud is not None
    assert rejected is None
    assert rejected_aud is None

    dynamic_verifier = ClerkReadTokenVerifier(resource_url, "*", allow_dynamic_clients=True)
    assert (await dynamic_verifier.verify_token(make_token("dcr-client-1", aud=None))) is not None
    assert (
        await dynamic_verifier.verify_token(
            make_token("https://client.example.test/oauth.json", aud="https://client.example.test/oauth.json")
        )
    ) is not None
    assert (
        await dynamic_verifier.verify_token(make_token("dcr-client-1", aud="https://wrong.example.test/mcp"))
    ) is None


@pytest.mark.asyncio
async def test_query_is_company_scoped_read_only_and_reports_metric_bases():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    statements = []
    @event.listens_for(engine.sync_engine, "before_cursor_execute")
    def capture_sql(conn, cursor, statement, parameters, context, executemany):
        statements.append(statement.lstrip().split(None, 1)[0].upper())
    tables = [Inventory.__table__, Sale.__table__, MarketplaceSalesUpload.__table__, SaleItem.__table__, AdSpend.__table__]
    async with engine.begin() as conn:
        for table in tables:
            await conn.run_sync(table.create)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as db:
        db.add_all([
            Sale(id=11, company_id=1, erp_order_id=11, issue_date=date(2026, 1, 10), total_value=150, channel=" shop ", status="PAID"),
            Sale(id=22, company_id=2, erp_order_id=22, issue_date=date(2026, 1, 10), total_value=900, channel="SHOP", status="PAID"),
            SaleItem(id=1, sale_id=11, company_id=1, code="1", quantity=2, price=50),
            SaleItem(id=2, sale_id=22, company_id=2, code="1", quantity=9, price=100),
            SaleItem(id=3, sale_id=22, company_id=1, code="2", quantity=9, price=100),
            SaleItem(id=4, sale_id=11, company_id=2, code="2", quantity=9, price=100),
            AdSpend(id=1, company_id=1, product_sku="SKU-1", channel=" Shop ", spend_date=date(2026, 1, 10), spent=10, revenue=50),
            AdSpend(id=2, company_id=2, product_sku="SKU-1", channel="SHOP", spend_date=date(2026, 1, 10), spent=80, revenue=300),
            Inventory(id=1, company_id=1, material_id=1, product_name="Item", sku="SKU-1", quantity=4, reserved=1),
            Inventory(id=2, company_id=2, material_id=1, product_name="Other", sku="SKU-1", quantity=99, reserved=0),
        ])
        await db.commit()
        statements.clear()
        before = {table.name: await db.scalar(text(f"SELECT COUNT(*) FROM {table.name}")) for table in tables}
        result = await query_company(db, company_id=1, start_date=date(2026, 1, 1), end_date=date(2026, 1, 31), channel=" sHoP ", sku="SKU-1")
        after = {table.name: await db.scalar(text(f"SELECT COUNT(*) FROM {table.name}")) for table in tables}
    await engine.dispose()
    assert before == after
    assert set(statements) == {"SELECT"}
    assert result["ads"]["spend"] == 10
    assert result["ads"]["attributed_revenue"] == 50
    assert result["ads"]["acos_percent"] == 20
    assert result["sales"]["revenue"] == 100
    assert result["sales"]["tacos_percent"] == 10
    assert result["sales"]["sku_item_revenue"] == 100
    assert "exact mapped material_id" in result["sales"]["revenue_basis"]
    assert "SUM(SaleItem.quantity * SaleItem.price)" in result["sales"]["tacos_basis"]
    assert result["inventory"]["rows"][0]["quantity"] == 4


@pytest.mark.asyncio
async def test_query_distinguishes_empty_zero_denominator_unlinked_and_truncation():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    tables = [Inventory.__table__, Sale.__table__, MarketplaceSalesUpload.__table__, SaleItem.__table__, AdSpend.__table__]
    async with engine.begin() as conn:
        for table in tables:
            await conn.run_sync(table.create)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as db:
        db.add_all([
            Inventory(id=1, company_id=3, material_id=1, product_name="A", sku="A", quantity=0, reserved=0),
            Inventory(id=2, company_id=3, material_id=2, product_name="B", sku="B", quantity=1, reserved=0),
            Inventory(id=3, company_id=3, material_id=3, product_name="C", sku="B", quantity=1, reserved=0),
            AdSpend(id=1, company_id=3, product_sku="A", channel="SHOP", spend_date=date(2026, 1, 2), spent=0, revenue=0),
        ])
        await db.commit()
        result = await query_company(db, company_id=3, start_date=date(2026, 1, 1), end_date=date(2026, 1, 31), sku="MISSING", inventory_limit=1)
        truncated = await query_company(db, company_id=3, start_date=date(2026, 1, 1), end_date=date(2026, 1, 31), inventory_limit=1)
        ambiguous = await query_company(db, company_id=3, start_date=date(2026, 1, 1), end_date=date(2026, 1, 31), sku="B")
    await engine.dispose()
    assert result["ads"]["acos_percent"] is None
    assert result["sales"]["tacos_percent"] is None
    assert result["sales"]["status"] == "unavailable"
    assert result["sales"]["sku_link_status"] == "missing_inventory_mapping"
    assert result["sales"]["revenue"] is None
    assert result["sales"]["sku_item_revenue"] is None
    assert result["inventory"]["status"] == "unavailable"
    assert ambiguous["sales"]["sku_link_status"] == "ambiguous_inventory_mapping"
    assert ambiguous["sales"]["revenue"] is None
    assert ambiguous["sales"]["sku_item_revenue"] is None
    assert ambiguous["sales"]["tacos_percent"] is None
    assert ambiguous["inventory"]["rows"] == []
    assert ambiguous["inventory"]["status"] == "unavailable"
    assert result["inventory"]["truncated"] is False
    assert truncated["inventory"]["status"] == "truncated"
    assert truncated["inventory"]["truncated"] is True


@pytest.mark.asyncio
async def test_query_trims_padded_erp_skus_consolidates_voltages_and_separates_pareto_vs_platform_acos():
    from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem

    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    statements = []

    @event.listens_for(engine.sync_engine, "before_cursor_execute")
    def capture_sql(conn, cursor, statement, parameters, context, executemany):
        statements.append(statement.lstrip().split(None, 1)[0].upper())

    tables = [
        Inventory.__table__,
        Sale.__table__,
        MarketplaceSalesUpload.__table__,
        SaleItem.__table__,
        AdSpend.__table__,
        AdsProductGroup.__table__,
        AdsProductGroupItem.__table__,
    ]
    async with engine.begin() as conn:
        for table in tables:
            await conn.run_sync(table.create)

    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as db:
        db.add_all([
            AdsProductGroup(id=1, company_id=1, code="AF_12L", name="Air Fryer 12L", channel="SHOPEE"),
            AdsProductGroupItem(company_id=1, group_id=1, product_sku="5000", is_primary=True),
            AdsProductGroupItem(company_id=1, group_id=1, product_sku="5001"),
            Inventory(id=1, company_id=1, material_id=416, product_name="AF 127V", sku="5000     ", quantity=17, reserved=0),
            Inventory(id=2, company_id=1, material_id=417, product_name="AF 220V", sku="5001     ", quantity=131, reserved=0),
            Sale(id=1, company_id=1, erp_order_id=1, issue_date=date(2026, 11, 13), total_value=454.9, channel="SHOPEE", status="PAID"),
            Sale(id=2, company_id=1, erp_order_id=2, issue_date=date(2026, 11, 13), total_value=454.9, channel="SHOPEE", status="PAID"),
            SaleItem(id=1, sale_id=1, company_id=1, code="416", quantity=1, price=454.9),
            SaleItem(id=2, sale_id=2, company_id=1, code="417", quantity=1, price=454.9),
            AdSpend(
                id=1,
                company_id=1,
                ads_group_id=1,
                product_sku="5000",
                channel="SHOPEE",
                marketplace="SHOPEE",
                spend_date=date(2026, 11, 13),
                spent=74.25,
                revenue=1364.7,
                orders_with_ads=1,
            ),
        ])
        await db.commit()
        statements.clear()
        result = await query_company(
            db,
            company_id=1,
            start_date=date(2026, 11, 13),
            end_date=date(2026, 11, 13),
            channel="Shopee",
            sku="5000",
        )
    await engine.dispose()

    assert set(statements) == {"SELECT"}
    assert result["sales"]["sku_link_status"] == "linked"
    assert result["sales"]["revenue"] == pytest.approx(909.8)
    assert result["sales"]["sku_item_revenue"] == pytest.approx(909.8)
    assert result["sales"]["valid_order_count"] == 2
    assert result["sales"]["tacos_percent"] == pytest.approx(8.16)
    # 1 of 2 ERP orders via Ads -> pareto_attributed_revenue = 454.90, ACOS = 16.32%;
    # raw platform GMV remains explicitly separated (1364.70, 5.44%).
    assert result["ads"]["pareto_attributed_revenue"] == pytest.approx(454.9)
    assert result["ads"]["pareto_acos_percent"] == pytest.approx(16.32)
    assert result["ads"]["platform_attributed_revenue"] == pytest.approx(1364.7)
    assert result["ads"]["platform_acos_percent"] == pytest.approx(5.44)
    assert [row["sku"] for row in result["inventory"]["rows"]] == ["5000", "5001"]


def test_api_base_url_accepts_secure_and_loopback_destinations():
    from app.modules.bot_query.mcp_server import MCPConfig

    for url in ("http://127.0.0.1:8000", "http://[::1]:8000", "http://localhost:8000", "https://api.example.test"):
        assert MCPConfig("company", "secret", url).api_base_url == url


@pytest.mark.parametrize("url", [
    "http://api.example.test", "ftp://localhost", "https:///missing-host",
    "https://user:password@example.test", "https://example.test/path",
    "https://example.test?secret=token", "https://example.test?",
    "https://example.test#fragment", "https://example.test#",
    "https://example.test:bad", "http://127.0.0.1:99999",
])
def test_api_base_url_rejects_unsafe_urls_without_echoing_secrets(url):
    from app.modules.bot_query.mcp_server import MCPConfig

    with pytest.raises(ValueError) as error:
        MCPConfig("company", "private-token-marker", url)
    assert url not in str(error.value)
    assert "private-token-marker" not in str(error.value)


@pytest.mark.asyncio
async def test_mcp_request_failure_does_not_expose_sensitive_details(caplog):
    import httpx
    from mcp import Client
    from app.modules.bot_query.mcp_server import MCPConfig, create_server

    async def fail(request):
        raise httpx.ConnectError("exception-marker", request=request)

    api_url, token = "https://private-url-marker.test", "private-token-marker"
    async with Client(create_server(
        MCPConfig("company", token, api_url), transport=httpx.MockTransport(fail)
    )) as client:
        result = await client.call_tool("pareto_query", {
            "start_date": "2026-01-01", "end_date": "2026-01-02"
        })
    assert result.structured_content == {"error": "Pareto API request failed"}
    for marker in (api_url, token, "exception-marker"):
        assert marker not in str(result.structured_content)
        assert marker not in caplog.text


@pytest.mark.asyncio
async def test_uvicorn_stdio_mcp_integration_uses_real_auth_and_capabilities(tmp_path, monkeypatch):
    import asyncio
    import os
    import socket
    import sys
    import time
    from pathlib import Path
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    import httpx
    import jwt
    import uvicorn
    from cryptography.hazmat.primitives.asymmetric import rsa
    from fastapi import FastAPI
    from mcp import ClientSession
    from mcp.client.stdio import StdioServerParameters, stdio_client
    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.core.company import Company, UserCompany
    import app.core.auth_middleware as auth_middleware
    from app.core.auth_middleware import CompanyMiddleware
    from app.modules.audit.models import AuditEvent
    from app.modules.auth.models import Team, TeamCompany, TeamMember
    from app.modules.bot_query.models import McpWriteOperation
    from app.modules.bot_query.router import router
    from app.modules.config.models import AppConfig
    from app.modules.finance.marketplace.models import MarketplaceSalesUpload
    from app.modules.inventory.models import Inventory, InventoryItemHistory, ProductProfile
    from app.modules.organization.models import (
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        CoverageAssignment,
        CoveragePlan,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserAccessRoleAssignment,
        UserResponsibilityAssignment,
    )
    from app.modules.purchase.models import PurchaseItem
    from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem, DailySummary, Sale, SaleItem
    from app.modules.shipping.correios_schemas import CorreiosCreateResponse, CorreiosPrepostagemItem, CorreiosPrepostagemListResponse, CorreiosTrackingResponse
    from app.modules.shipping.correios_service import CorreiosCwsService, CorreiosError
    from app.core import database

    new_tools = [
        "pareto_sales_dashboard_get",
        "pareto_sales_margin_simulate",
        "pareto_inventory_catalog_list",
        "pareto_inventory_product_get",
        "pareto_correios_prepostagens_list",
        "pareto_correios_tracking_get",
        "pareto_correios_embalagens_list",
    ]
    write_tools = [
        "pareto_inventory_product_update",
        "pareto_inventory_stock_entry_create",
        "pareto_correios_prepostagem_create",
        "pareto_correios_prepostagem_cancel",
    ]
    tracking_code = "AB123456789BR"
    prepostagens = AsyncMock(return_value=CorreiosPrepostagemListResponse(
        itens=[CorreiosPrepostagemItem(id="pre-1", codigo_objeto=tracking_code, destinatario_nome="Synthetic recipient")],
    ))
    tracking = AsyncMock(return_value=CorreiosTrackingResponse(codigo_objeto=tracking_code))
    issue = AsyncMock(return_value=CorreiosCreateResponse(id="pre-1", codigo_objeto=tracking_code, raw={"address": "Synthetic address"}))
    cancel = AsyncMock(return_value={"resultadoCancelamento": "OK"})
    monkeypatch.setattr(CorreiosCwsService, "list_prepostagens", prepostagens)
    monkeypatch.setattr(CorreiosCwsService, "get_tracking", tracking)
    monkeypatch.setattr(CorreiosCwsService, "create_prepostagem", issue)
    monkeypatch.setattr(CorreiosCwsService, "cancel_prepostagem", cancel)

    db_path = tmp_path / "synthetic-api.sqlite3"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path.as_posix()}")
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(database, "async_session_factory", sessions)
    monkeypatch.setattr(auth_middleware, "SessionLocal", sessions)
    monkeypatch.setattr(auth_middleware.settings, "ENV", "test")
    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = signing_key.public_key()
    monkeypatch.setattr(auth_middleware, "_get_signing_key_resilient", lambda _token: SimpleNamespace(key=public_key))
    auth_middleware._user_auth_cache.clear()
    auth_middleware._company_auth_cache.clear()

    tables = [Company, UserCompany, Team, TeamCompany, TeamMember, AccessCapability,
              AccessRole, AccessRoleCapability, UserAccessRoleAssignment,
              CoverageAssignment, CoveragePlan, OperationalResponsibility,
              OrganizationTeamMembership, ResponsibilityCapability,
              UserResponsibilityAssignment, Inventory, Sale, SaleItem, AdSpend,
              MarketplaceSalesUpload, AppConfig, ProductProfile, PurchaseItem, AdsProductGroup,
              AdsProductGroupItem, DailySummary, AuditEvent, InventoryItemHistory, McpWriteOperation]
    async with engine.begin() as connection:
        for model in tables:
            await connection.run_sync(lambda sync, table=model.__table__: table.create(sync, checkfirst=True))
        await connection.execute(text('CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT, nickname TEXT, image TEXT, email TEXT)'))
        await connection.execute(text('CREATE TABLE "account" ("accountId" TEXT, "providerId" TEXT, "userId" TEXT)'))
        await connection.execute(text('INSERT INTO "user" VALUES (\'user-allowed\',\'Allowed\',NULL,NULL,\'allowed@example.test\'),(\'user-no-cap\',\'No capability\',NULL,NULL,\'no-cap@example.test\')'))
        await connection.execute(text('INSERT INTO "account" VALUES (\'clerk-allowed\',\'clerk\',\'user-allowed\'),(\'clerk-no-cap\',\'clerk\',\'user-no-cap\')'))
    async with sessions() as db:
        db.add_all([
            Company(id=1, slug="company-1", name="Synthetic One", erp_server="local", erp_database="synthetic", erp_user="none", erp_password="none", schema_name="public"),
            Company(id=2, slug="company-2", name="Synthetic Two", erp_server="local", erp_database="synthetic", erp_user="none", erp_password="none", schema_name="public"),
            UserCompany(user_id="user-allowed", company_id=1, role="user"),
            UserCompany(user_id="user-no-cap", company_id=1, role="user"),
            AccessCapability(id=1, key="sales.view", resource="sales", action="view"),
            AccessCapability(id=2, key="marketing.view", resource="marketing", action="view"),
            AccessCapability(id=3, key="inventory.view", resource="inventory", action="view"),
            AccessCapability(id=4, key="mcp.access", resource="mcp", action="access", is_sensitive=True),
            AccessCapability(id=5, key="operations.view", resource="operations", action="view"),
            AccessCapability(id=6, key="inventory.update", resource="inventory", action="update"),
            AccessCapability(id=7, key="operations.manage", resource="operations", action="manage"),
            AccessRole(id=1, company_id=1, slug="reader", name="Reader", default_scope="company"),
            AccessRoleCapability(id=1, role_id=1, capability_id=1),
            AccessRoleCapability(id=2, role_id=1, capability_id=2),
            AccessRoleCapability(id=3, role_id=1, capability_id=3),
            AccessRoleCapability(id=4, role_id=1, capability_id=4),
            AccessRole(id=2, company_id=1, slug="erp-no-mcp", name="ERP Without MCP", default_scope="company"),
            AccessRoleCapability(id=5, role_id=2, capability_id=1),
            AccessRoleCapability(id=6, role_id=2, capability_id=2),
            AccessRoleCapability(id=7, role_id=2, capability_id=3),
            AccessRoleCapability(id=8, role_id=1, capability_id=5),
            AccessRoleCapability(id=9, role_id=1, capability_id=6),
            AccessRoleCapability(id=10, role_id=1, capability_id=7),
            UserAccessRoleAssignment(company_id=1, user_id="user-allowed", role_id=1),
            UserAccessRoleAssignment(company_id=1, user_id="user-no-cap", role_id=2),
            Sale(id=1, company_id=1, erp_order_id=1, issue_date=date(2026,1,10), total_value=125, channel="SHOP", status="PAID"),
            Sale(id=2, company_id=2, erp_order_id=2, issue_date=date(2026,1,10), total_value=999, channel="SHOP", status="PAID"),
            AdSpend(id=1, company_id=1, product_sku="SKU-1", channel="SHOP", spend_date=date(2026,1,10), spent=10, revenue=50),
            AdSpend(id=2, company_id=2, product_sku="SKU-2", channel="SHOP", spend_date=date(2026,1,10), spent=90, revenue=300),
            Inventory(id=1, company_id=1, material_id=1, product_name="Synthetic one", sku="SKU-1", quantity=4, reserved=1),
            Inventory(id=2, company_id=2, material_id=2, product_name="Synthetic two", sku="SKU-2", quantity=99, reserved=0),
            ProductProfile(company_id=1, product_sku="SKU-1", cost_price=30, tax_credit=2),
            AppConfig(company_id=1, key="marketplace_MERCADO LIVRE_commission", value="20"),
            AppConfig(company_id=1, key="tax_percent", value="0"),
            AppConfig(company_id=1, key="marketplace_ML_difal", value="0"),
        ])
        await db.commit()

    app = FastAPI()
    app.add_middleware(CompanyMiddleware)
    app.include_router(router)
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(("127.0.0.1", 0))
    sock.listen(128)
    port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(app, log_level="error", lifespan="off", timeout_graceful_shutdown=3))
    server_task = asyncio.create_task(server.serve(sockets=[sock]))
    try:
        deadline = time.monotonic() + 10
        while not server.started and time.monotonic() < deadline:
            await asyncio.sleep(0.02)
        assert server.started, "test API did not start before deadline"
        base_url = f"http://127.0.0.1:{port}"
        def make_token(subject, key=signing_key, scope=None, expires_at=None, aud=None):
            claims = {"sub": subject, "iss": auth_middleware.CLERK_ISSUER, "exp": expires_at or int(time.time()) + 300}
            if aud is not None:
                claims["aud"] = aud
            if scope is not None:
                claims["scope"] = scope
                claims["client_id"] = "openmausbot-test-client"
            return jwt.encode(claims, key, algorithm="RS256", headers={"kid": "synthetic"})
        path = "/api/v1/bot-query?start_date=2026-01-01&end_date=2026-01-31"
        headers = {"Authorization": f"Bearer {make_token('clerk-allowed')}", "x-company-slug": "company-1"}
        async with httpx.AsyncClient(base_url=base_url, timeout=3) as api:
            response = await api.get(path, headers=headers)
            assert response.status_code == 200, response.text
            expected = response.json()
            assert expected["company_id"] == 1
            assert expected["sales"]["revenue"] == 125
            assert [row["sku"] for row in expected["inventory"]["rows"]] == ["SKU-1"]
            assert (await api.get(path, headers={**headers, "Authorization": f"Bearer {make_token('clerk-allowed', rsa.generate_private_key(public_exponent=65537, key_size=2048))}"})).status_code == 401
            assert (await api.get(path, headers={"x-company-slug": "company-1"})).status_code == 401
            assert (await api.get(path, headers={**headers, "x-company-slug": "company-2"})).status_code == 403
            no_caps = {"Authorization": f"Bearer {make_token('clerk-no-cap')}", "x-company-slug": "company-1"}
            assert (await api.get(path, headers=no_caps)).status_code == 200
            shipping_path = "/api/v1/bot-query/correios/prepostagens"
            assert (await api.get(shipping_path, headers=no_caps)).status_code == 403
            assert (await api.get(shipping_path, headers={**headers, "x-company-slug": "company-2"})).status_code == 403
            prepostagens.assert_not_awaited()
            profile_path = "/api/v1/bot-query/inventory/product"
            profile_changes = {"sku": "SKU-1", "changes": {"display_name": "Updated"}}
            assert (await api.patch(profile_path, headers=no_caps, json=profile_changes)).status_code == 403
            assert (await api.patch(profile_path, headers=headers, json={**profile_changes, "sku": "SKU-2"})).status_code == 404
            assert (await api.post(f"{shipping_path}/cancel", headers=no_caps, json={
                "prepostagem_id": "pre-1", "idempotency_key": "forbidden-cancel-0001",
            })).status_code == 403
            cancel.assert_not_awaited()
            invalid_margin = await api.get(
                "/api/v1/bot-query/sales/margin/simulation",
                params={"volume": 1, "sku": "SKU-1", "unit_price": 100, "target_margin_percent": 20},
                headers=headers,
            )
            assert invalid_margin.status_code == 422
            companies_resp = await api.get(
                "/api/v1/bot-query/companies",
                headers={"Authorization": f"Bearer {make_token('clerk-no-cap')}"},
            )
            assert companies_resp.status_code == 200
            assert [c["slug"] for c in companies_resp.json()["companies"]] == ["company-1"]

        child_env = os.environ.copy()
        child_env.update({"PARETO_MCP_COMPANY_SLUG": "company-1", "PARETO_MCP_BEARER_TOKEN": make_token("clerk-allowed"), "PARETO_API_BASE_URL": base_url})
        parameters = StdioServerParameters(command=sys.executable, args=["-m", "app.modules.bot_query.mcp_server"], env=child_env, cwd=str(Path(__file__).resolve().parents[1]))
        async with stdio_client(parameters) as (read_stream, write_stream):
            async with ClientSession(read_stream, write_stream) as client:
                await client.initialize()
                tools = await client.list_tools()
                assert [tool.name for tool in tools.tools] == [
                    "pareto_companies_list",
                    "pareto_query",
                    "pareto_tasks_list",
                    "pareto_cases_list",
                    "pareto_task_create",
                    "pareto_task_update",
                    "pareto_task_register_evidence_and_review",
                    "pareto_case_open_or_update",
                    "pareto_case_resolve",
                    "pareto_luneta_cycles_list",
                    "pareto_luneta_period_get",
                    "pareto_luneta_logs_list",
                    "pareto_luneta_goal_save",
                    "pareto_luneta_log_create",
                    "pareto_marketing_dashboard_get",
                    "pareto_marketing_grid_get",
                    "pareto_marketing_groups_list",
                    "pareto_marketing_guidance_get",
                    "pareto_marketing_spend_upsert",
                    "pareto_marketing_spend_delete",
                    "pareto_marketing_group_manage",
                    "pareto_marketing_reprocess",
                    "pareto_marketing_excel_export",
                    *new_tools,
                    *write_tools,
                ]
                result = await client.call_tool("pareto_query", {"start_date": "2026-01-01", "end_date": "2026-01-31"})
                assert result.structured_content == expected

                async def call(name, args=None):
                    result = await client.call_tool(name, args or {})
                    assert not result.is_error, result.content
                    return result.structured_content

                sales_dates = {"start_date": "2026-01-01", "end_date": "2026-01-31"}
                sales = await call("pareto_sales_dashboard_get", {**sales_dates, "comparison": "previous_period"})
                assert sales["kpis"]["total_revenue"] == 125
                assert sales["previous"]["kpis"]["total_revenue"] == 0
                invalid_comparison = await call("pareto_sales_dashboard_get", {**sales_dates, "comparison": "custom"})
                assert invalid_comparison["error_code"] == "validation_error"

                inventory = await call("pareto_inventory_catalog_list")
                assert [item["product_sku"] for item in inventory["items"]] == ["SKU-1"]
                product = await call("pareto_inventory_product_get", {"sku": "1"})
                assert (product["quantity"], product["reserved"], product["cost_price"]) == (4, 1, 30)
                missing = await call("pareto_inventory_product_get", {"sku": "SKU-2"})
                assert missing["error_code"] == "not_found"
                long_numeric_sku = await call("pareto_inventory_product_get", {"sku": "9" * 30})
                assert long_numeric_sku["error_code"] == "not_found"

                scenario = {"sku": "SKU-1", "marketplace": "ML", "volume": 10, "ads_cost": 50, "freight_per_unit": 3}
                margin = await call("pareto_sales_margin_simulate", {"scenario": {**scenario, "unit_price": 100}})
                assert (margin["commission"], margin["net_profit"], margin["margin_percent"]) == (200, 440, 44)
                target = await call("pareto_sales_margin_simulate", {"scenario": {**scenario, "target_margin_percent": 20}})
                assert target["unit_price"] == 60
                assert target["margin_percent"] == 20
                impossible = await call("pareto_sales_margin_simulate", {"scenario": {**scenario, "target_margin_percent": 90}})
                assert impossible["error_code"] == "validation_error"

                shipments = await call("pareto_correios_prepostagens_list", {"codigo_objeto": tracking_code})
                assert shipments["itens"][0]["codigo_objeto"] == tracking_code
                assert "destinatario_nome" not in shipments["itens"][0]
                assert prepostagens.await_args.kwargs["company_id"] == 1
                assert prepostagens.await_args.kwargs["codigo_objeto"] == tracking_code
                assert (await call("pareto_correios_tracking_get", {"codigo_objeto": tracking_code}))["codigo_objeto"] == tracking_code
                assert tracking.await_args.kwargs["company_id"] == 1
                assert (await call("pareto_correios_embalagens_list"))["count"] > 0

        from mcp.client.streamable_http import create_mcp_http_client, streamable_http_client

        mcp_sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        mcp_sock.bind(("127.0.0.1", 0))
        mcp_sock.listen(128)
        mcp_port = mcp_sock.getsockname()[1]
        monkeypatch.setenv("PARETO_MCP_HTTP_ENABLED", "true")
        monkeypatch.setenv("PARETO_API_BASE_URL", base_url)
        monkeypatch.setenv("PARETO_MCP_HTTP_RESOURCE_URL", f"http://127.0.0.1:{mcp_port}/mcp")
        monkeypatch.setenv("PARETO_MCP_OAUTH_CLIENT_ID", "openmausbot-test-client")
        from app.modules.bot_query.http_server import create_http_app

        mcp_app = create_http_app()
        mcp_server = uvicorn.Server(uvicorn.Config(mcp_app, log_level="error", timeout_graceful_shutdown=3))
        mcp_task = asyncio.create_task(mcp_server.serve(sockets=[mcp_sock]))
        try:
            deadline = time.monotonic() + 10
            while not mcp_server.started and time.monotonic() < deadline:
                await asyncio.sleep(0.02)
            assert mcp_server.started, "test MCP HTTP server did not start before deadline"
            mcp_url = f"http://127.0.0.1:{mcp_port}/mcp"
            resource_url = mcp_url
            async with httpx.AsyncClient(timeout=3) as raw:
                initialize = {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
                    "protocolVersion": "2025-03-26", "capabilities": {},
                    "clientInfo": {"name": "local-test", "version": "1"},
                }}
                assert (await raw.post(mcp_url, json=initialize, headers={"x-company-slug": "company-1"})).status_code == 401
                assert (await raw.post(mcp_url, json=initialize, headers={
                    "Authorization": f"Bearer {make_token('clerk-allowed', rsa.generate_private_key(public_exponent=65537, key_size=2048), scope='pareto:read')}",
                    "x-company-slug": "company-1",
                })).status_code == 401
                assert (await raw.post(mcp_url, json=initialize, headers={
                    "Authorization": f"Bearer {make_token('clerk-allowed')}",
                    "x-company-slug": "company-1",
                })).status_code == 401
                assert (await raw.post(mcp_url, json=initialize, headers={
                    "Authorization": f"Bearer {make_token('clerk-allowed', scope='pareto:read', expires_at=int(time.time()) - 1)}",
                    "x-company-slug": "company-1",
                })).status_code == 401
                assert (await raw.post(mcp_url, json=initialize, headers={
                    "Authorization": f"Bearer {make_token('clerk-allowed', scope='pareto:read', aud='https://wrong.example/mcp')}",
                    "x-company-slug": "company-1",
                })).status_code == 401

            auth_headers = {
                "Authorization": f"Bearer {make_token('clerk-allowed', scope='pareto:read', aud=resource_url)}",
                "x-company-slug": "company-1",
            }
            async with create_mcp_http_client(headers=auth_headers) as http_client:
                async with streamable_http_client(mcp_url, http_client=http_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()
                        tools = await client.list_tools()
                        assert [tool.name for tool in tools.tools] == [
                            "pareto_companies_list",
                            "pareto_query",
                            "pareto_tasks_list",
                            "pareto_cases_list",
                            "pareto_task_create",
                            "pareto_task_update",
                            "pareto_task_register_evidence_and_review",
                            "pareto_case_open_or_update",
                            "pareto_case_resolve",
                            "pareto_luneta_cycles_list",
                            "pareto_luneta_period_get",
                            "pareto_luneta_logs_list",
                            "pareto_luneta_goal_save",
                            "pareto_luneta_log_create",
                            "pareto_marketing_dashboard_get",
                            "pareto_marketing_grid_get",
                            "pareto_marketing_groups_list",
                            "pareto_marketing_guidance_get",
                            "pareto_marketing_spend_upsert",
                            "pareto_marketing_spend_delete",
                            "pareto_marketing_group_manage",
                            "pareto_marketing_reprocess",
                            "pareto_marketing_excel_export",
                            *new_tools,
                            *write_tools,
                        ]
                        assert all(tool.annotations.read_only_hint for tool in tools.tools if tool.name in new_tools)
                        assert all(not tool.annotations.read_only_hint for tool in tools.tools if tool.name in write_tools)
                        result = await client.call_tool("pareto_query", {
                            "start_date": "2026-01-01", "end_date": "2026-01-31",
                        })
                        assert result.structured_content == expected
                        result = await client.call_tool("pareto_inventory_product_get", {"sku": "SKU-1"})
                        assert result.structured_content["cost_price"] == 30
                        blocked = await client.call_tool("pareto_inventory_product_update", profile_changes)
                        assert blocked.structured_content["error_code"] == "insufficient_scope"

            # Without x-company-slug header & public OAuth token without aud: auto-selects single authorized company
            async with create_mcp_http_client(headers={
                "Authorization": f"Bearer {make_token('clerk-no-cap', scope='pareto:read')}",
            }) as http_client:
                async with streamable_http_client(mcp_url, http_client=http_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()
                        allowed_no_cap = await client.call_tool("pareto_query", {
                            "start_date": "2026-01-01", "end_date": "2026-01-31",
                        })
                        assert allowed_no_cap.structured_content == expected
                        denied_other_company = await client.call_tool("pareto_query", {
                            "start_date": "2026-01-01", "end_date": "2026-01-31",
                            "company_slug": "company-2",
                        })
                        assert denied_other_company.structured_content == {"error": "Pareto API request failed"}

            async with create_mcp_http_client(headers={
                "Authorization": f"Bearer {make_token('clerk-allowed', scope='pareto:read', aud=resource_url)}",
                "x-company-slug": "company-2",
            }) as http_client:
                async with streamable_http_client(mcp_url, http_client=http_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()
                        denied = await client.call_tool("pareto_query", {
                            "start_date": "2026-01-01", "end_date": "2026-01-31",
                        })
                        assert denied.structured_content == {"error": "Pareto API request failed"}

            async with create_mcp_http_client(headers={
                "Authorization": f"Bearer {make_token('clerk-allowed', scope='pareto:read pareto:write', aud=resource_url)}",
            }) as http_client:
                async with streamable_http_client(mcp_url, http_client=http_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()

                        async def write(name, arguments):
                            response = await client.call_tool(name, arguments)
                            assert not response.is_error, response.content
                            return response.structured_content

                        updated = await write("pareto_inventory_product_update", {
                            "sku": "1", "changes": {"display_name": "Updated", "cost_price": 30},
                        })
                        assert (updated["product_sku"], updated["display_name"], updated["tax_credit"]) == ("SKU-1", "Updated", 2)
                        entry = {"sku": "SKU-1", "quantity": 2, "unit_cost": 60, "idempotency_key": "test-stock-entry-0001"}
                        stock, replay = await asyncio.gather(
                            write("pareto_inventory_stock_entry_create", entry),
                            write("pareto_inventory_stock_entry_create", entry),
                        )
                        assert stock == replay
                        assert (stock["quantity"], stock["cost_price"]) == (6, 40)
                        conflict = await write("pareto_inventory_stock_entry_create", {**entry, "quantity": 3})
                        assert conflict["error_code"] == "conflict"

                        party = {"nome": "Pessoa de teste", "endereco": {
                            "cep": "01001000", "logradouro": "Rua de teste", "numero": "1",
                            "bairro": "Centro", "cidade": "São Paulo", "uf": "SP",
                        }}
                        shipment = {"idempotency_key": "test-shipment-create-001", "payload": {
                            "codigo_servico": "03298", "remetente": party, "destinatario": party,
                            "formato_objeto": "1", "peso_gramas": 200, "ciente_objeto_nao_proibido": True,
                            "itens_declaracao_conteudo": [{"conteudo": "Item de teste", "valor": "50.00"}],
                        }}
                        issued = await write("pareto_correios_prepostagem_create", shipment)
                        assert issued["codigo_objeto"] == tracking_code
                        assert "raw" not in issued
                        assert await write("pareto_correios_prepostagem_create", shipment) == issued
                        issue.assert_awaited_once()
                        assert issue.await_args.kwargs["company_id"] == 1

                        cancellation = {"prepostagem_id": issued["id"], "idempotency_key": "test-shipment-cancel-001"}
                        cancel.side_effect = [CorreiosError("Rejeição sintética", 400), {"resultadoCancelamento": "OK"}]
                        rejected = await write("pareto_correios_prepostagem_cancel", cancellation)
                        assert rejected["status_code"] == 400
                        cancelled = await write("pareto_correios_prepostagem_cancel", cancellation)
                        assert cancelled["request_accepted"] is True
                        assert await write("pareto_correios_prepostagem_cancel", cancellation) == cancelled
                        assert cancel.await_count == 2

                        issue.side_effect = httpx.ReadTimeout("Synthetic network timeout")
                        ambiguous = {**shipment, "idempotency_key": "test-shipment-create-002"}
                        failed = await write("pareto_correios_prepostagem_create", ambiguous)
                        assert failed["status_code"] == 502
                        locked = await write("pareto_correios_prepostagem_create", ambiguous)
                        assert locked["error_code"] == "locked"
                        assert issue.await_count == 2

            async with sessions() as db:
                audit_rows = (await db.execute(text(
                    "SELECT action, actor_type, actor_id, source_client FROM audit_events ORDER BY id"
                ))).all()
                assert audit_rows == [
                    (action, "agent", "user-allowed", "mcp")
                    for action in (
                        "inventory.product_profile_updated", "inventory.stock_movement_created",
                        "correios.prepostagem_created", "correios.prepostagem_cancelled",
                    )
                ]
        finally:
            mcp_server.should_exit = True
            try:
                await asyncio.wait_for(mcp_task, timeout=5)
            except asyncio.TimeoutError:
                mcp_task.cancel()
                await asyncio.gather(mcp_task, return_exceptions=True)
            mcp_sock.close()
    finally:
        server.should_exit = True
        try:
            await asyncio.wait_for(server_task, timeout=5)
        except asyncio.TimeoutError:
            server_task.cancel()
            await asyncio.gather(server_task, return_exceptions=True)
        sock.close()
        await engine.dispose()
        auth_middleware._user_auth_cache.clear()
        auth_middleware._company_auth_cache.clear()


def test_implemented_capabilities_include_bot_query_and_operations():
    from app.modules.organization.capabilities import is_capability_implemented

    for key in (
        "sales.view",
        "marketing.view",
        "inventory.view",
        "operations.view",
        "operations.manage",
    ):
        assert is_capability_implemented(key) is True


@pytest.mark.asyncio
async def test_oauth_discovery_without_auth_and_slug_returns_401_www_authenticate(monkeypatch):
    import asyncio
    import socket
    import time

    import httpx
    import uvicorn

    monkeypatch.setenv("PARETO_MCP_HTTP_ENABLED", "true")
    monkeypatch.setenv("PARETO_API_BASE_URL", "http://127.0.0.1:8000")
    monkeypatch.setenv("PARETO_MCP_OAUTH_CLIENT_ID", "openmausbot-test-client")

    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(("127.0.0.1", 0))
    sock.listen(128)
    port = sock.getsockname()[1]
    monkeypatch.setenv("PARETO_MCP_HTTP_RESOURCE_URL", f"http://127.0.0.1:{port}/mcp")

    from app.modules.bot_query.http_server import create_http_app

    mcp_app = create_http_app()
    mcp_server = uvicorn.Server(uvicorn.Config(mcp_app, log_level="error", timeout_graceful_shutdown=3))
    mcp_task = asyncio.create_task(mcp_server.serve(sockets=[sock]))
    try:
        deadline = time.monotonic() + 10
        while not mcp_server.started and time.monotonic() < deadline:
            await asyncio.sleep(0.02)
        assert mcp_server.started
        async with httpx.AsyncClient(timeout=3) as client:
            resp = await client.post(
                f"http://127.0.0.1:{port}/mcp",
                json={
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "initialize",
                    "params": {
                        "protocolVersion": "2025-03-26",
                        "capabilities": {},
                        "clientInfo": {"name": "discovery-test", "version": "1"},
                    },
                },
            )
            assert resp.status_code == 401
            assert "www-authenticate" in {k.lower() for k in resp.headers.keys()}
    finally:
        mcp_server.should_exit = True
        try:
            await asyncio.wait_for(mcp_task, timeout=5)
        except asyncio.TimeoutError:
            mcp_task.cancel()
            await asyncio.gather(mcp_task, return_exceptions=True)
        sock.close()


@pytest.mark.asyncio
async def test_oauth_token_isolation_scopes_and_mcp_hybrid_writes(tmp_path, monkeypatch):
    import asyncio
    import socket
    import time
    from types import SimpleNamespace

    import httpx
    import jwt
    import uvicorn
    from cryptography.hazmat.primitives.asymmetric import rsa
    from fastapi import FastAPI
    from mcp import ClientSession
    from mcp.client.streamable_http import create_mcp_http_client, streamable_http_client
    from sqlalchemy import select, text
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.core import database
    import app.core.auth_middleware as auth_middleware
    from app.core.auth_middleware import CompanyMiddleware
    from app.core.company import Company, UserCompany
    from app.modules.audit.models import AuditEvent
    from app.modules.auth.models import Team, TeamCompany, TeamMember
    from app.modules.bot_query.router import router as bot_query_router
    from app.modules.organization.models import (
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        CoverageAssignment,
        CoveragePlan,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserAccessRoleAssignment,
        UserResponsibilityAssignment,
    )
    from app.modules.tasks.focus_models import TaskActivity
    from app.modules.tasks.models import (
        Task,
        TaskAssignee,
        TaskBoard,
        TaskChecklistItem,
        TaskChecklistTemplate,
        TaskChecklistTemplateItem,
        TaskDependency,
        TaskResourceLink,
    )
    from app.modules.tasks.router import router as tasks_router
    from app.modules.tasks.workflow_models import ApprovalDecision, ApprovalRequest
    from app.modules.workflow.models import DecisionInvalidation, OperationalCase, OperationalEvent

    db_path = tmp_path / "synthetic-write.sqlite3"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path.as_posix()}")
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(database, "async_session_factory", sessions)
    monkeypatch.setattr(auth_middleware, "SessionLocal", sessions)
    monkeypatch.setattr(auth_middleware.settings, "ENV", "test")

    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = signing_key.public_key()
    monkeypatch.setattr(auth_middleware, "_get_signing_key_resilient", lambda _token: SimpleNamespace(key=public_key))
    auth_middleware._user_auth_cache.clear()
    auth_middleware._company_auth_cache.clear()

    tables = [
        Company,
        UserCompany,
        Team,
        TeamCompany,
        TeamMember,
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        UserAccessRoleAssignment,
        CoverageAssignment,
        CoveragePlan,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserResponsibilityAssignment,
        TaskBoard,
        Task,
        TaskAssignee,
        TaskChecklistTemplate,
        TaskChecklistTemplateItem,
        TaskChecklistItem,
        TaskDependency,
        TaskResourceLink,
        TaskActivity,
        ApprovalRequest,
        ApprovalDecision,
        OperationalCase,
        OperationalEvent,
        DecisionInvalidation,
        AuditEvent,
    ]
    async with engine.begin() as connection:
        for model in tables:
            await connection.run_sync(lambda sync, table=model.__table__: table.create(sync, checkfirst=True))
        await connection.execute(
            text('CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT, nickname TEXT, image TEXT, email TEXT)')
        )
        await connection.execute(
            text('CREATE TABLE "account" ("accountId" TEXT, "providerId" TEXT, "userId" TEXT)')
        )
        await connection.execute(
            text(
                'INSERT INTO "user" VALUES '
                '(\'user-matt\',\'Matt Bot\',NULL,NULL,\'matt@example.test\'),'
                '(\'user-human\',\'Guilherme\',NULL,NULL,\'gui@example.test\')'
            )
        )
        await connection.execute(
            text(
                'INSERT INTO "account" VALUES '
                '(\'clerk-matt\',\'clerk\',\'user-matt\'),'
                '(\'clerk-human-no-mcp\',\'clerk\',\'user-human\')'
            )
        )

    async with sessions() as db:
        db.add_all([
            Company(
                id=1,
                slug="company-1",
                name="Synthetic One",
                erp_server="local",
                erp_database="synthetic",
                erp_user="none",
                erp_password="none",
                schema_name="public",
            ),
            UserCompany(user_id="user-matt", company_id=1, role="user"),
            UserCompany(user_id="user-human", company_id=1, role="user"),
            AccessCapability(id=1, key="tasks.create", resource="tasks", action="create"),
            AccessCapability(id=2, key="tasks.edit", resource="tasks", action="edit"),
            AccessCapability(id=3, key="tasks.assign", resource="tasks", action="assign"),
            AccessCapability(id=4, key="operations.view", resource="operations", action="view"),
            AccessCapability(id=5, key="operations.manage", resource="operations", action="manage"),
            AccessCapability(id=6, key="mcp.access", resource="mcp", action="access", is_sensitive=True),
            AccessRole(id=1, company_id=1, slug="bot-operator", name="Bot Operator", default_scope="company"),
            AccessRoleCapability(id=1, role_id=1, capability_id=1),
            AccessRoleCapability(id=2, role_id=1, capability_id=2),
            AccessRoleCapability(id=3, role_id=1, capability_id=3),
            AccessRoleCapability(id=4, role_id=1, capability_id=4),
            AccessRoleCapability(id=5, role_id=1, capability_id=5),
            AccessRoleCapability(id=6, role_id=1, capability_id=6),
            AccessRole(id=2, company_id=1, slug="erp-operator", name="ERP Operator", default_scope="company"),
            AccessRoleCapability(id=7, role_id=2, capability_id=1),
            AccessRoleCapability(id=8, role_id=2, capability_id=2),
            AccessRoleCapability(id=9, role_id=2, capability_id=3),
            AccessRoleCapability(id=10, role_id=2, capability_id=4),
            AccessRoleCapability(id=11, role_id=2, capability_id=5),
            UserAccessRoleAssignment(company_id=1, user_id="user-matt", role_id=1),
            UserAccessRoleAssignment(company_id=1, user_id="user-human", role_id=2),
        ])
        await db.commit()

    app = FastAPI()
    app.add_middleware(CompanyMiddleware)
    app.include_router(bot_query_router)
    app.include_router(tasks_router, prefix="/api/v1/tasks")

    api_sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    api_sock.bind(("127.0.0.1", 0))
    api_sock.listen(128)
    api_port = api_sock.getsockname()[1]
    api_server = uvicorn.Server(uvicorn.Config(app, log_level="error", lifespan="off", timeout_graceful_shutdown=3))
    api_task = asyncio.create_task(api_server.serve(sockets=[api_sock]))

    mcp_sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    mcp_sock.bind(("127.0.0.1", 0))
    mcp_sock.listen(128)
    mcp_port = mcp_sock.getsockname()[1]
    mcp_url = f"http://127.0.0.1:{mcp_port}/mcp"

    try:
        deadline = time.monotonic() + 10
        while not api_server.started and time.monotonic() < deadline:
            await asyncio.sleep(0.02)
        assert api_server.started
        base_url = f"http://127.0.0.1:{api_port}"

        monkeypatch.setenv("PARETO_MCP_HTTP_ENABLED", "true")
        monkeypatch.setenv("PARETO_API_BASE_URL", base_url)
        monkeypatch.setenv("PARETO_MCP_HTTP_RESOURCE_URL", mcp_url)
        monkeypatch.setenv("PARETO_MCP_OAUTH_CLIENT_ID", "openmausbot-test-client")

        from app.modules.bot_query.http_server import create_http_app

        mcp_app = create_http_app()
        mcp_server = uvicorn.Server(uvicorn.Config(mcp_app, log_level="error", timeout_graceful_shutdown=3))
        mcp_task = asyncio.create_task(mcp_server.serve(sockets=[mcp_sock]))
        try:
            deadline = time.monotonic() + 10
            while not mcp_server.started and time.monotonic() < deadline:
                await asyncio.sleep(0.02)
            assert mcp_server.started

            def make_oauth_token(
                scope: str,
                *,
                subject: str = "clerk-matt",
                client_id: str = "openmausbot-test-client",
                aud: str = mcp_url,
            ) -> str:
                return jwt.encode(
                    {
                        "sub": subject,
                        "iss": auth_middleware.CLERK_ISSUER,
                        "exp": int(time.time()) + 300,
                        "aud": aud,
                        "client_id": client_id,
                        "scope": scope,
                    },
                    signing_key,
                    algorithm="RS256",
                    headers={"kid": "synthetic"},
                )

            read_only_token = make_oauth_token("pareto:read")
            read_write_token = make_oauth_token("pareto:read pareto:write")
            human_without_mcp_token = make_oauth_token("pareto:read pareto:write", subject="clerk-human-no-mcp")

            # 1. CompanyMiddleware isolation & scope enforcement on REST API (open access within authorized companies)
            async with httpx.AsyncClient(base_url=base_url, timeout=3) as api:
                # Authorized Clerk company member without mcp.access has full bot-query access inside company-1
                resp_human_tasks = await api.get(
                    "/api/v1/bot-query/tasks",
                    headers={"Authorization": f"Bearer {human_without_mcp_token}", "x-company-slug": "company-1"},
                )
                assert resp_human_tasks.status_code == 200
                resp_human_create = await api.post(
                    "/api/v1/bot-query/tasks",
                    json={"title": "Allowed for company member without mcp.access"},
                    headers={"Authorization": f"Bearer {human_without_mcp_token}", "x-company-slug": "company-1"},
                )
                assert resp_human_create.status_code == 201, resp_human_create.text

                # OAuth token blocked outside /api/v1/bot-query*
                resp_other = await api.get(
                    "/api/v1/tasks/tasks",
                    headers={"Authorization": f"Bearer {read_write_token}", "x-company-slug": "company-1"},
                )
                assert resp_other.status_code == 403
                resp_human_other = await api.get(
                    "/api/v1/tasks/tasks",
                    headers={"Authorization": f"Bearer {human_without_mcp_token}", "x-company-slug": "company-1"},
                )
                assert resp_human_other.status_code == 403

                # Read-only OAuth token blocked on write bot-query endpoint
                resp_write_denied = await api.post(
                    "/api/v1/bot-query/tasks",
                    json={"title": "Should fail"},
                    headers={"Authorization": f"Bearer {read_only_token}", "x-company-slug": "company-1"},
                )
                assert resp_write_denied.status_code == 403

                # Missing x-company-slug rejected with 400
                resp_no_slug = await api.get(
                    "/api/v1/bot-query/tasks",
                    headers={"Authorization": f"Bearer {read_only_token}"},
                )
                assert resp_no_slug.status_code == 400

                # Wrong client_id and wrong audience rejected with 401
                resp_bad_client = await api.get(
                    "/api/v1/bot-query/tasks",
                    headers={
                        "Authorization": f"Bearer {make_oauth_token('pareto:read', client_id='other-client')}",
                        "x-company-slug": "company-1",
                    },
                )
                assert resp_bad_client.status_code == 401
                resp_bad_aud = await api.get(
                    "/api/v1/bot-query/tasks",
                    headers={
                        "Authorization": f"Bearer {make_oauth_token('pareto:read', aud='https://other.example/mcp')}",
                        "x-company-slug": "company-1",
                    },
                )
                assert resp_bad_aud.status_code == 401

                # Direct write works with pareto:write
                resp_direct_create = await api.post(
                    "/api/v1/bot-query/tasks",
                    json={"title": "Direct API task"},
                    headers={"Authorization": f"Bearer {read_write_token}", "x-company-slug": "company-1"},
                )
                assert resp_direct_create.status_code == 201, resp_direct_create.text

            # 2. Read-only MCP session blocks write tools cleanly before calling API
            async with create_mcp_http_client(
                headers={"Authorization": f"Bearer {read_only_token}", "x-company-slug": "company-1"}
            ) as http_client:
                async with streamable_http_client(mcp_url, http_client=http_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()
                        denied_write = await client.call_tool("pareto_task_create", {"title": "Blocked"})
                        assert denied_write.structured_content["error_code"] == "insufficient_scope"

            # 3. Full Read + Write Hybrid HITL workflow via Streamable HTTP MCP
            async with create_mcp_http_client(
                headers={"Authorization": f"Bearer {read_write_token}", "x-company-slug": "company-1"}
            ) as http_client:
                async with streamable_http_client(mcp_url, http_client=http_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()

                        created = await client.call_tool(
                            "pareto_task_create",
                            {
                                "title": "Revisar margem SKU-1",
                                "description": "Validar repasse de frete",
                                "priority": "high",
                                "assignee_ids": ["user-human"],
                                "checklist_items": ["Conferir custo", "Validar margem"],
                                "requires_evidence": True,
                            },
                        )
                        created_task = created.structured_content["task"]
                        task_id = created_task["id"]
                        assert created_task["title"] == "Revisar margem SKU-1"
                        assert created_task["assignees"][0]["id"] == "user-human"
                        assert len(created_task["subtasks"]) == 2

                        listed_tasks = await client.call_tool("pareto_tasks_list", {"include_checklist": True})
                        assert any(t["id"] == task_id for t in listed_tasks.structured_content["tasks"])

                        updated = await client.call_tool(
                            "pareto_task_update",
                            {
                                "task_id": task_id,
                                "status": "in_progress",
                                "comment": "Simulação concluída pelo agente Matt.",
                                "expected_version": created_task["version"],
                            },
                        )
                        updated_task = updated.structured_content["task"]
                        assert updated_task["status"] == "in_progress"
                        assert "[Nota MCP " in (updated_task["description"] or "")

                        reviewed = await client.call_tool(
                            "pareto_task_register_evidence_and_review",
                            {
                                "task_id": task_id,
                                "evidence_text": "Planilha de custo conferida e validada.",
                                "evidence_protocol": "EVD-2026-001",
                                "submit_for_review": True,
                            },
                        )
                        assert reviewed.structured_content["approval_state"] == "pending"
                        assert reviewed.structured_content["task"]["evidence_protocol"] == "EVD-2026-001"

                        # Open deduplicated case requiring human approval (HITL)
                        case_hitl = await client.call_tool(
                            "pareto_case_open_or_update",
                            {
                                "category": "STOCKOUT_RISK",
                                "cause_identifier": "sku:SKU-1:ruptura",
                                "title": "Risco de ruptura SKU-1",
                                "description": "Estoque cobre apenas 4 dias.",
                                "severity": "HIGH",
                                "status": "ACTION_PROPOSED",
                                "affected_skus": ["SKU-1"],
                                "submit_task_for_approval": True,
                            },
                        )
                        assert case_hitl.structured_content["action"] == "created"
                        assert case_hitl.structured_content["approval_state"] == "pending"
                        hitl_case_id = case_hitl.structured_content["case"]["case_id"]

                        # Updating the same root cause deduplicates instead of creating a second case
                        case_hitl_upd = await client.call_tool(
                            "pareto_case_open_or_update",
                            {
                                "category": "STOCKOUT_RISK",
                                "cause_identifier": "sku:SKU-1:ruptura",
                                "title": "Risco de ruptura SKU-1",
                                "description": "Cobertura caiu para 3 dias.",
                                "severity": "CRITICAL",
                                "status": "ACTION_PROPOSED",
                            },
                        )
                        assert case_hitl_upd.structured_content["action"] == "updated"
                        assert case_hitl_upd.structured_content["case"]["case_id"] == hitl_case_id

                        # Resolving case with pending human approval must be blocked
                        blocked_resolve = await client.call_tool(
                            "pareto_case_resolve",
                            {
                                "case_id": hitl_case_id,
                                "resolution_evidence": "Tentativa de fechar antes da aprovação.",
                            },
                        )
                        assert blocked_resolve.structured_content["error_code"] == "conflict"
                        assert blocked_resolve.structured_content["status_code"] == 409

                        # Internal operational case (without pending approval) can be resolved with evidence
                        case_direct = await client.call_tool(
                            "pareto_case_open_or_update",
                            {
                                "category": "ADS_OVERSPEND",
                                "cause_identifier": "camp:99:overspend",
                                "title": "ACOS elevado campanha 99",
                                "description": "ACOS acima da meta no período.",
                                "severity": "MEDIUM",
                                "status": "OPEN",
                            },
                        )
                        direct_case_id = case_direct.structured_content["case"]["case_id"]
                        direct_task_id = case_direct.structured_content["task_id"]

                        listed_cases = await client.call_tool("pareto_cases_list", {})
                        case_ids = {c["case_id"] for c in listed_cases.structured_content["cases"]}
                        assert {hitl_case_id, direct_case_id}.issubset(case_ids)

                        resolved = await client.call_tool(
                            "pareto_case_resolve",
                            {
                                "case_id": direct_case_id,
                                "resolution_evidence": "Orçamento ajustado e ACOS normalizado em 18%.",
                            },
                        )
                        assert resolved.structured_content["case"]["status"] == "RESOLVED"

            # Verify DB persistence: ApprovalRequest, TaskActivity (mcp), AuditEvent (agent/mcp), resolved task
            async with sessions() as db:
                approval_rows = (
                    await db.execute(select(ApprovalRequest).where(ApprovalRequest.task_id == task_id))
                ).scalars().all()
                assert len(approval_rows) == 1
                assert approval_rows[0].state == "pending"
                assert approval_rows[0].requested_by == "user-matt"

                comment_rows = (
                    await db.execute(
                        select(TaskActivity).where(
                            TaskActivity.task_id == task_id,
                            TaskActivity.event_type == "task_comment_added",
                        )
                    )
                ).scalars().all()
                assert len(comment_rows) == 1
                assert comment_rows[0].source_client == "mcp"

                linked_task = (
                    await db.execute(select(Task).where(Task.id == direct_task_id))
                ).scalar_one()
                assert linked_task.status == "done"

                audit_rows = (
                    await db.execute(
                        select(AuditEvent).where(
                            AuditEvent.company_id == 1,
                            AuditEvent.actor_type == "agent",
                            AuditEvent.source_client == "mcp",
                        )
                    )
                ).scalars().all()
                audit_actions = {row.action for row in audit_rows}
                assert {
                    "mcp.task.created",
                    "mcp.task.updated",
                    "mcp.task.evidence_review",
                    "mcp.case.upserted",
                    "mcp.case.resolved",
                }.issubset(audit_actions)
        finally:
            mcp_server.should_exit = True
            try:
                await asyncio.wait_for(mcp_task, timeout=5)
            except asyncio.TimeoutError:
                mcp_task.cancel()
                await asyncio.gather(mcp_task, return_exceptions=True)
            mcp_sock.close()
    finally:
        api_server.should_exit = True
        try:
            await asyncio.wait_for(api_task, timeout=5)
        except asyncio.TimeoutError:
            api_task.cancel()
            await asyncio.gather(api_task, return_exceptions=True)
        api_sock.close()
        await engine.dispose()
        auth_middleware._user_auth_cache.clear()
        auth_middleware._company_auth_cache.clear()


@pytest.mark.asyncio
async def test_integrated_main_app_mcp_single_endpoint_multi_company_and_discovery(tmp_path, monkeypatch):
    from contextlib import AsyncExitStack, asynccontextmanager
    import time
    from types import SimpleNamespace

    import httpx
    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa
    from fastapi import FastAPI
    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client
    from sqlalchemy import select, text
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.core import database
    import app.core.auth_middleware as auth_middleware
    from app.core.auth_middleware import CompanyMiddleware
    from app.core.company import Company, UserCompany
    from app.main import configure_integrated_mcp
    from app.modules.audit.models import AuditEvent
    from app.modules.auth.models import Team, TeamCompany, TeamMember
    from app.modules.bot_query.router import router as bot_query_router
    from app.modules.organization.models import (
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        CoverageAssignment,
        CoveragePlan,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserAccessRoleAssignment,
        UserResponsibilityAssignment,
    )
    from app.modules.tasks.focus_models import TaskActivity
    from app.modules.tasks.models import (
        Task,
        TaskAssignee,
        TaskBoard,
        TaskChecklistItem,
        TaskChecklistTemplate,
        TaskChecklistTemplateItem,
        TaskDependency,
        TaskResourceLink,
    )
    from app.modules.tasks.workflow_models import ApprovalDecision, ApprovalRequest

    db_path = tmp_path / "synthetic-integrated.sqlite3"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path.as_posix()}")
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(database, "async_session_factory", sessions)
    monkeypatch.setattr(auth_middleware, "SessionLocal", sessions)
    monkeypatch.setattr(auth_middleware.settings, "ENV", "test")

    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(
        auth_middleware,
        "_get_signing_key_resilient",
        lambda _token: SimpleNamespace(key=signing_key.public_key()),
    )
    auth_middleware._user_auth_cache.clear()
    auth_middleware._company_auth_cache.clear()

    tables = [
        Company,
        UserCompany,
        Team,
        TeamCompany,
        TeamMember,
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        UserAccessRoleAssignment,
        CoverageAssignment,
        CoveragePlan,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserResponsibilityAssignment,
        TaskBoard,
        Task,
        TaskAssignee,
        TaskChecklistTemplate,
        TaskChecklistTemplateItem,
        TaskChecklistItem,
        TaskDependency,
        TaskResourceLink,
        TaskActivity,
        ApprovalRequest,
        ApprovalDecision,
        AuditEvent,
    ]
    async with engine.begin() as connection:
        for model in tables:
            await connection.run_sync(lambda sync, table=model.__table__: table.create(sync, checkfirst=True))
        await connection.execute(
            text('CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT, nickname TEXT, image TEXT, email TEXT)')
        )
        await connection.execute(
            text('CREATE TABLE "account" ("accountId" TEXT, "providerId" TEXT, "userId" TEXT)')
        )
        await connection.execute(
            text(
                'INSERT INTO "user" VALUES '
                '(\'user-multi\',\'Multi User\',NULL,NULL,\'multi@example.test\'),'
                '(\'user-single\',\'Single User\',NULL,NULL,\'single@example.test\')'
            )
        )
        await connection.execute(
            text(
                'INSERT INTO "account" VALUES '
                '(\'clerk-multi\',\'clerk\',\'user-multi\'),'
                '(\'clerk-single\',\'clerk\',\'user-single\')'
            )
        )

    async with sessions() as db:
        db.add_all([
            Company(
                id=1,
                slug="animoshop",
                name="AnimoShop",
                erp_server="local",
                erp_database="synthetic",
                erp_user="none",
                erp_password="none",
                schema_name="public",
            ),
            Company(
                id=2,
                slug="novoon",
                name="Novoon",
                erp_server="local",
                erp_database="synthetic",
                erp_user="none",
                erp_password="none",
                schema_name="public",
            ),
            UserCompany(user_id="user-multi", company_id=1, role="user"),
            UserCompany(user_id="user-multi", company_id=2, role="user"),
            UserCompany(user_id="user-single", company_id=1, role="user"),
        ])
        await db.commit()

    origin = "https://api.pareto.test"
    mcp_url = f"{origin}/mcp"
    dcr_client_id = "dcr-openbot-dynamic"
    cimd_client_id = "https://openbot.example.test/client-metadata.json"
    monkeypatch.setenv("PARETO_MCP_HTTP_ENABLED", "true")
    monkeypatch.setenv("PARETO_MCP_HTTP_RESOURCE_URL", mcp_url)
    monkeypatch.setenv("PARETO_MCP_OAUTH_CLIENT_ID", "*")

    @asynccontextmanager
    async def integrated_lifespan(target_app: FastAPI):
        async with AsyncExitStack() as stack:
            mcp_subapp = getattr(target_app.state, "mcp_subapp", None)
            if mcp_subapp is not None:
                await stack.enter_async_context(mcp_subapp.router.lifespan_context(mcp_subapp))
            yield

    app = FastAPI(lifespan=integrated_lifespan)
    app.add_middleware(CompanyMiddleware)
    app.include_router(bot_query_router)

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    @app.get("/")
    async def root():
        return {"app": "Pareto"}

    subapp = configure_integrated_mcp(app)
    assert subapp is not None

    def make_public_oauth_token(subject: str, *, client_id: str = dcr_client_id, aud: str | None = None) -> str:
        claims = {
            "sub": subject,
            "iss": auth_middleware.CLERK_ISSUER,
            "exp": int(time.time()) + 300,
            "client_id": client_id,
            "scope": "offline_access pareto:read pareto:write",
        }
        if aud is not None:
            claims["aud"] = aud
        return jwt.encode(claims, signing_key, algorithm="RS256", headers={"kid": "synthetic"})

    asgi_transport = httpx.ASGITransport(app=app)
    try:
        async with integrated_lifespan(app):
            async with httpx.AsyncClient(transport=asgi_transport, base_url=origin) as raw:
                assert (await raw.get("/health")).status_code == 200
                assert (await raw.get("/")).json()["app"] == "Pareto"
                meta = await raw.get("/.well-known/oauth-protected-resource/mcp")
                assert meta.status_code == 200
                assert meta.json()["resource"] == mcp_url
                assert meta.json()["scopes_supported"] == ["pareto:read", "pareto:write", "offline_access"]

                # Wrong aud is still rejected even when dynamic clients are allowed
                bad_aud_resp = await raw.post(
                    "/mcp",
                    json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": {"name": "t", "version": "1"}}},
                    headers={"Authorization": f"Bearer {make_public_oauth_token('clerk-multi', aud='https://other.example/mcp')}"},
                )
                assert bad_aud_resp.status_code == 401

            # Multi-company user without x-company-slug (DCR client): pareto_companies_list works, ambiguous write asks selection
            async with httpx.AsyncClient(
                transport=asgi_transport,
                headers={"Authorization": f"Bearer {make_public_oauth_token('clerk-multi', client_id=dcr_client_id)}"},
            ) as http_client:
                async with streamable_http_client(mcp_url, http_client=http_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()
                        companies = await client.call_tool("pareto_companies_list", {})
                        slugs = [c["slug"] for c in companies.structured_content["companies"]]
                        assert slugs == ["animoshop", "novoon"]

                        needs_company = await client.call_tool("pareto_tasks_list", {})
                        assert needs_company.structured_content["error_code"] == "company_selection_required"
                        assert [c["slug"] for c in needs_company.structured_content["available_companies"]] == [
                            "animoshop",
                            "novoon",
                        ]

                        created_novoon = await client.call_tool(
                            "pareto_task_create",
                            {"title": "Tarefa Novoon via MCP único", "company_slug": "novoon"},
                        )
                        assert "task" in created_novoon.structured_content, created_novoon.structured_content
                        assert created_novoon.structured_content["task"]["title"] == "Tarefa Novoon via MCP único"

            # Single-company user with CIMD client and aud=client_id: auto-selects animoshop with no company_slug header or arg
            async with httpx.AsyncClient(
                transport=asgi_transport,
                headers={"Authorization": f"Bearer {make_public_oauth_token('clerk-single', client_id=cimd_client_id, aud=cimd_client_id)}"},
            ) as http_client:
                async with streamable_http_client(mcp_url, http_client=http_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()
                        created_animo = await client.call_tool(
                            "pareto_task_create",
                            {"title": "Auto company AnimoShop"},
                        )
                        assert created_animo.structured_content["task"]["title"] == "Auto company AnimoShop"

                        listed_animo = await client.call_tool("pareto_tasks_list", {})
                        titles = {t["title"] for t in listed_animo.structured_content["tasks"]}
                        assert "Auto company AnimoShop" in titles
                        assert "Tarefa Novoon via MCP único" not in titles

                        denied_novoon = await client.call_tool(
                            "pareto_tasks_list",
                            {"company_slug": "novoon"},
                        )
                        assert denied_novoon.structured_content["status_code"] == 403

            async with sessions() as db:
                rows = (await db.execute(select(Task))).scalars().all()
                assert len(rows) == 2
                assert {(r.company_id, r.title) for r in rows} == {
                    (1, "Auto company AnimoShop"),
                    (2, "Tarefa Novoon via MCP único"),
                }
    finally:
        await engine.dispose()
        auth_middleware._user_auth_cache.clear()
        auth_middleware._company_auth_cache.clear()


@pytest.mark.asyncio
async def test_luneta_mcp_tools_isolation_scope_and_audit(tmp_path, monkeypatch):
    import json
    import time
    from contextlib import AsyncExitStack, asynccontextmanager
    from types import SimpleNamespace

    import httpx
    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa
    from fastapi import FastAPI
    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client
    from sqlalchemy import select, text
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.core import auth_middleware, database
    from app.core.company import Company, UserCompany
    from app.main import configure_integrated_mcp
    from app.modules.audit.models import AuditEvent
    from app.modules.auth.models import Team, TeamCompany, TeamMember
    from app.modules.bot_query.router import router as bot_query_router
    from app.modules.config.models import AppConfig
    from app.modules.inventory.models import Inventory, ProductProfile
    from app.modules.organization.models import (
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        CoverageAssignment,
        CoveragePlan,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserAccessRoleAssignment,
        UserResponsibilityAssignment,
    )
    from app.modules.sales.models import (
        DailySummary,
        GoalActivityLog,
        GoalProduct,
        SOPSheet,
        SOPSheetProduct,
        SOPTarget,
        Sale,
        SaleItem,
        SmartGoal,
    )

    db_path = tmp_path / "synthetic-luneta.sqlite3"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path.as_posix()}")
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(database, "async_session_factory", sessions)
    monkeypatch.setattr(auth_middleware, "SessionLocal", sessions)
    monkeypatch.setattr(auth_middleware.settings, "ENV", "test")

    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(
        auth_middleware,
        "_get_signing_key_resilient",
        lambda _token: SimpleNamespace(key=signing_key.public_key()),
    )
    auth_middleware._user_auth_cache.clear()
    auth_middleware._company_auth_cache.clear()

    tables = [
        Company,
        UserCompany,
        Team,
        TeamCompany,
        TeamMember,
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        UserAccessRoleAssignment,
        CoverageAssignment,
        CoveragePlan,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserResponsibilityAssignment,
        AuditEvent,
        AppConfig,
        Inventory,
        ProductProfile,
        DailySummary,
        Sale,
        SaleItem,
        SmartGoal,
        GoalProduct,
        GoalActivityLog,
        SOPSheet,
        SOPSheetProduct,
        SOPTarget,
    ]
    async with engine.begin() as conn:
        for model in tables:
            await conn.run_sync(lambda sync, table=model.__table__: table.create(sync, checkfirst=True))
        await conn.execute(
            text('CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT, nickname TEXT, image TEXT, email TEXT)')
        )
        await conn.execute(
            text('CREATE TABLE "account" ("accountId" TEXT, "providerId" TEXT, "userId" TEXT)')
        )
        await conn.execute(
            text(
                'INSERT INTO "user" VALUES '
                '(\'user-animo\',\'Animo User\',NULL,NULL,\'animo@example.test\'),'
                '(\'user-novoon\',\'Novoon User\',NULL,NULL,\'novoon@example.test\')'
            )
        )
        await conn.execute(
            text(
                'INSERT INTO "account" VALUES '
                '(\'clerk-animo\',\'clerk\',\'user-animo\'),'
                '(\'clerk-novoon\',\'clerk\',\'user-novoon\')'
            )
        )

    origin = "https://pareto.luneta.test"
    mcp_url = f"{origin}/mcp"
    client_id = "openbot-luneta-client"
    monkeypatch.setenv("PARETO_MCP_HTTP_ENABLED", "true")
    monkeypatch.setenv("PARETO_MCP_HTTP_RESOURCE_URL", mcp_url)
    monkeypatch.setenv("PARETO_MCP_OAUTH_CLIENT_ID", client_id)

    async with sessions() as db:
        db.add_all([
            Company(id=1, name="AnimoShop", slug="animoshop", schema_name="public", erp_server="local", erp_database="db", erp_user="u", erp_password="p", is_active=True),
            Company(id=2, name="Novoon", slug="novoon", schema_name="public", erp_server="local", erp_database="db", erp_user="u", erp_password="p", is_active=True),
            UserCompany(user_id="user-animo", company_id=1, role="admin", is_default=True),
            UserCompany(user_id="user-novoon", company_id=2, role="admin", is_default=True),
            Inventory(id=1, company_id=1, material_id=101, product_name="Cadeira Gamer", sku="CAD-101", quantity=50, reserved=0, cost_price=200.0),
            Sale(
                id=1,
                company_id=1,
                erp_order_id=1,
                issue_date=date(2026, 2, 10),
                total_value=800.0,
                channel="MERCADO LIVRE",
                status="PAID",
                items=json.dumps([{"code": "101", "name": "Cadeira Gamer", "quantity": 2, "price": 400.0}]),
            ),
            SaleItem(id=1, sale_id=1, company_id=1, code="101", name="Cadeira Gamer", quantity=2, price=400.0, cost=200.0),
            Sale(
                id=2,
                company_id=1,
                erp_order_id=2,
                issue_date=date(2026, 3, 5),
                total_value=2250.0,
                channel="MERCADO LIVRE",
                status="PAID",
                items=json.dumps([{"code": "101", "name": "Cadeira Gamer", "quantity": 5, "price": 450.0}]),
            ),
            SaleItem(id=2, sale_id=2, company_id=1, code="101", name="Cadeira Gamer", quantity=5, price=450.0, cost=200.0),
            DailySummary(id=1, company_id=1, summary_date=date(2026, 3, 5), total_revenue=2250.0, total_orders=1, total_items=5, gross_profit=1250.0, canceled_revenue=0.0, canceled_count=0),
            SmartGoal(id=99, company_id=2, year=2026, month=3, target_revenue=9999.0, target_items=99, status="active"),
            SOPSheet(id=1, company_id=1, name="Principal", start_year=2026, start_month=1, end_year=2026, end_month=12, display_order=0),
            SOPSheetProduct(id=1, sheet_id=1, material_id=101, initial_stock=50, display_order=0),
            SOPTarget(id=1, company_id=1, material_id=101, year=2026, month=3, target_qty=20, target_price=460.0),
        ])
        await db.commit()

    @asynccontextmanager
    async def integrated_lifespan(target_app: FastAPI):
        async with AsyncExitStack() as stack:
            mcp_subapp = getattr(target_app.state, "mcp_subapp", None)
            if mcp_subapp is not None:
                await stack.enter_async_context(mcp_subapp.router.lifespan_context(mcp_subapp))
            yield

    app = FastAPI(lifespan=integrated_lifespan)
    app.add_middleware(auth_middleware.CompanyMiddleware)
    app.include_router(bot_query_router)
    configure_integrated_mcp(app)

    def make_token(subject: str, *, scope: str) -> str:
        claims = {
            "sub": subject,
            "iss": auth_middleware.CLERK_ISSUER,
            "exp": int(time.time()) + 300,
            "client_id": client_id,
            "scope": scope,
            "aud": mcp_url,
        }
        return jwt.encode(claims, signing_key, algorithm="RS256", headers={"kid": "synthetic"})

    asgi_transport = httpx.ASGITransport(app=app)
    try:
        async with integrated_lifespan(app):
            # 1. Read-only OAuth token can read cycles/period, but is blocked from writing Luneta goals or logs
            async with httpx.AsyncClient(
                transport=asgi_transport,
                headers={"Authorization": f"Bearer {make_token('clerk-animo', scope='pareto:read')}"},
            ) as ro_client:
                async with streamable_http_client(mcp_url, http_client=ro_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()
                        denied_save = await client.call_tool(
                            "pareto_luneta_goal_save",
                            {"year": 2026, "month": 3, "products": [{"product_code": "CAD-101", "target_volume": 10}]},
                        )
                        assert denied_save.structured_content["error_code"] == "insufficient_scope"

                        denied_log = await client.call_tool(
                            "pareto_luneta_log_create",
                            {"year": 2026, "month": 3, "description": "Sem scope write"},
                        )
                        assert denied_log.structured_content["error_code"] == "insufficient_scope"

                        # Tenant isolation: Animo user must not read Novoon cycles
                        denied_novoon = await client.call_tool("pareto_luneta_cycles_list", {"company_slug": "novoon"})
                        assert denied_novoon.structured_content["status_code"] == 403

            # 2. Read+Write OAuth token saves goal, inspects period + SKU filter + SOP preview + context, and creates log
            async with httpx.AsyncClient(
                transport=asgi_transport,
                headers={"Authorization": f"Bearer {make_token('clerk-animo', scope='pareto:read pareto:write')}"},
            ) as rw_client:
                async with streamable_http_client(mcp_url, http_client=rw_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()

                        saved = await client.call_tool(
                            "pareto_luneta_goal_save",
                            {
                                "year": 2026,
                                "month": 3,
                                "status": "active",
                                "products": [
                                    {
                                        "product_code": "CAD-101",
                                        "product_name": "Cadeira Gamer",
                                        "target_volume": 15,
                                        "weekly_config": [
                                            {"period": 1, "volume": 10, "price": 450.0},
                                            {"period": 2, "volume": 5, "price": 460.0},
                                        ],
                                    },
                                    {
                                        "product_code": "MESA-02",
                                        "product_name": "Mesa Office",
                                        "target_volume": 4,
                                        "weekly_config": [{"period": 1, "volume": 4, "price": 300.0}],
                                    },
                                ],
                            },
                        )
                        assert saved.structured_content["period"] == "2026-03"
                        assert saved.structured_content["goal"]["status"] == "active"
                        assert saved.structured_content["goal"]["target_items"] == 19
                        assert saved.structured_content["read_only"] is False

                        cycles = await client.call_tool("pareto_luneta_cycles_list", {})
                        assert [c["period"] for c in cycles.structured_content["cycles"]] == ["2026-03"]
                        assert cycles.structured_content["cycles"][0]["actual_revenue"] == 2250.0

                        period_filtered = await client.call_tool(
                            "pareto_luneta_period_get",
                            {
                                "year": 2026,
                                "month": 3,
                                "sku": "cad-101",
                                "include_context": True,
                                "include_ai_insights": True,
                                "include_sop_preview": True,
                            },
                        )
                        body = period_filtered.structured_content
                        assert body["goal"]["status"] == "active"
                        assert [p["product_code"] for p in body["products"]] == ["CAD-101"]
                        assert [p["product_code"] for p in body["performance"]["products"]] == ["CAD-101"]
                        assert [p["product_code"] for p in body["context"]["products"]] == ["CAD-101"]
                        assert body["sop_preview"]["products"][0]["sop_target_volume"] == 20
                        assert list(body["ai_insights"]["micro"].keys()) == ["CAD-101"]

                        log_created = await client.call_tool(
                            "pareto_luneta_log_create",
                            {
                                "year": 2026,
                                "month": 3,
                                "sku": "CAD-101",
                                "product_name": "Cadeira Gamer",
                                "week_number": 1,
                                "action_type": "note",
                                "description": "Ajuste tático validado via MCP.",
                            },
                        )
                        assert log_created.structured_content["log"]["sku"] == "CAD-101"

                        logs = await client.call_tool(
                            "pareto_luneta_logs_list",
                            {"year": 2026, "month": 3, "sku": "CAD-101"},
                        )
                        descriptions = [item["description"] for item in logs.structured_content["logs"]]
                        assert "Ajuste tático validado via MCP." in descriptions

            async with sessions() as db:
                audits = (await db.execute(select(AuditEvent).where(AuditEvent.company_id == 1))).scalars().all()
                assert {(a.actor_type, a.source_client, a.action) for a in audits} == {
                    ("agent", "mcp", "mcp.luneta.goal_saved"),
                    ("agent", "mcp", "mcp.luneta.log_created"),
                }
                novoon_logs = (await db.execute(select(GoalActivityLog).where(GoalActivityLog.company_id == 2))).scalars().all()
                assert novoon_logs == []
    finally:
        await engine.dispose()
        auth_middleware._user_auth_cache.clear()
        auth_middleware._company_auth_cache.clear()


@pytest.mark.asyncio
async def test_marketing_mcp_tools_isolation_scope_and_audit(monkeypatch, tmp_path):
    from contextlib import AsyncExitStack, asynccontextmanager
    import json
    import time
    from types import SimpleNamespace

    from cryptography.hazmat.primitives.asymmetric import rsa
    from fastapi import FastAPI
    import httpx
    import jwt
    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client
    from sqlalchemy import select

    import app.core.auth_middleware as auth_middleware
    import app.core.database as database
    from app.core.company import Company, UserCompany
    from app.main import configure_integrated_mcp
    from app.modules.audit.models import AuditEvent
    from app.modules.auth.models import Team, TeamCompany, TeamMember
    from app.modules.bot_query.router import router as bot_query_router
    from app.modules.config.models import AppConfig
    from app.modules.inventory.models import Inventory, ProductProfile
    from app.modules.organization.models import (
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        CoverageAssignment,
        CoveragePlan,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserAccessRoleAssignment,
        UserResponsibilityAssignment,
    )
    from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
    from app.modules.sales.models import (
        AdSpend,
        AdsAllocationAudit,
        AdsDailySnapshot,
        AdsPlan,
        AdsProductGroup,
        AdsProductGroupItem,
        AdsSafetyProfile,
        GoalProduct,
        Sale,
        SaleItem,
        SmartGoal,
    )
    from app.modules.workflow.models import DecisionInvalidation, OperationalCase

    db_path = tmp_path / "synthetic-marketing.sqlite3"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path.as_posix()}")
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(database, "async_session_factory", sessions)
    monkeypatch.setattr(auth_middleware, "SessionLocal", sessions)
    monkeypatch.setattr(auth_middleware.settings, "ENV", "test")

    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(
        auth_middleware,
        "_get_signing_key_resilient",
        lambda _token: SimpleNamespace(key=signing_key.public_key()),
    )
    auth_middleware._user_auth_cache.clear()
    auth_middleware._company_auth_cache.clear()

    tables = [
        Company,
        UserCompany,
        Team,
        TeamCompany,
        TeamMember,
        AccessCapability,
        AccessRole,
        AccessRoleCapability,
        UserAccessRoleAssignment,
        CoverageAssignment,
        CoveragePlan,
        OperationalResponsibility,
        OrganizationTeamMembership,
        ResponsibilityCapability,
        UserResponsibilityAssignment,
        AuditEvent,
        AppConfig,
        Inventory,
        ProductProfile,
        Sale,
        SaleItem,
        AdSpend,
        AdsProductGroup,
        AdsProductGroupItem,
        AdsPlan,
        AdsDailySnapshot,
        AdsAllocationAudit,
        AdsSafetyProfile,
        SmartGoal,
        GoalProduct,
        PurchaseOrder,
        PurchaseItem,
        ImportOperation,
        OperationalCase,
        DecisionInvalidation,
    ]
    async with engine.begin() as conn:
        for model in tables:
            await conn.run_sync(lambda sync, table=model.__table__: table.create(sync, checkfirst=True))
        await conn.execute(
            text('CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT, nickname TEXT, image TEXT, email TEXT)')
        )
        await conn.execute(
            text('CREATE TABLE "account" ("accountId" TEXT, "providerId" TEXT, "userId" TEXT)')
        )
        await conn.execute(
            text(
                'INSERT INTO "user" VALUES '
                '(\'user-animo\',\'Animo User\',NULL,NULL,\'animo@example.test\'),'
                '(\'user-novoon\',\'Novoon User\',NULL,NULL,\'novoon@example.test\')'
            )
        )
        await conn.execute(
            text(
                'INSERT INTO "account" VALUES '
                '(\'clerk-animo\',\'clerk\',\'user-animo\'),'
                '(\'clerk-novoon\',\'clerk\',\'user-novoon\')'
            )
        )

    origin = "https://pareto.marketing.test"
    mcp_url = f"{origin}/mcp"
    client_id = "openbot-marketing-client"
    monkeypatch.setenv("PARETO_MCP_HTTP_ENABLED", "true")
    monkeypatch.setenv("PARETO_MCP_HTTP_RESOURCE_URL", mcp_url)
    monkeypatch.setenv("PARETO_MCP_OAUTH_CLIENT_ID", client_id)

    async with sessions() as db:
        db.add_all([
            Company(id=1, name="AnimoShop", slug="animoshop", schema_name="public", erp_server="local", erp_database="db", erp_user="u", erp_password="p", is_active=True),
            Company(id=2, name="Novoon", slug="novoon", schema_name="public", erp_server="local", erp_database="db", erp_user="u", erp_password="p", is_active=True),
            UserCompany(user_id="user-animo", company_id=1, role="admin", is_default=True),
            UserCompany(user_id="user-novoon", company_id=2, role="admin", is_default=True),
            Inventory(id=1, company_id=1, material_id=5000, product_name="Air Fryer 12L 127V", sku="5000", quantity=80, reserved=0, cost_price=150.0),
            Inventory(id=2, company_id=1, material_id=5001, product_name="Air Fryer 12L 220V", sku="5001", quantity=40, reserved=0, cost_price=150.0),
            Inventory(id=3, company_id=2, material_id=9000, product_name="Produto Novoon", sku="9000", quantity=10, reserved=0, cost_price=100.0),
            ProductProfile(
                company_id=1,
                product_sku="5000",
                display_name="Air Fryer 12L 127V",
            ),
            ProductProfile(
                company_id=1,
                product_sku="5001",
                display_name="Air Fryer 12L 220V",
            ),
            # Padded ERP code "5000   " + "5001" for AnimoShop with R$ 50.00 freight (905.49 items + 50.00 = 955.49)
            Sale(
                id=1,
                company_id=1,
                erp_order_id=101,
                issue_date=date(2026, 11, 13),
                total_value=955.49,
                channel="SHOPEE",
                status="PAID",
                items=json.dumps([
                    {"code": "5000   ", "name": "Air Fryer 12L 127V", "quantity": 2, "price": 300.0},
                    {"code": "5001", "name": "Air Fryer 12L 220V", "quantity": 1, "price": 305.49},
                ]),
            ),
            SaleItem(id=1, sale_id=1, company_id=1, code="5000   ", name="Air Fryer 12L 127V", quantity=2, price=300.0, cost=150.0),
            SaleItem(id=2, sale_id=1, company_id=1, code="5001", name="Air Fryer 12L 220V", quantity=1, price=305.49, cost=150.0),
            # Other channel revenue on the same day so TACOS differs from channel ACOS
            Sale(
                id=2,
                company_id=1,
                erp_order_id=102,
                issue_date=date(2026, 11, 13),
                total_value=500.00,
                channel="MERCADO LIVRE",
                status="PAID",
                items=json.dumps([{"code": "5000", "name": "Air Fryer 12L 127V", "quantity": 1, "price": 500.0}]),
            ),
            SaleItem(id=3, sale_id=2, company_id=1, code="5000", name="Air Fryer 12L 127V", quantity=1, price=500.0, cost=150.0),
            # Protected imported row from Shopee report + isolated Novoon row
            # Consolidated 127V/220V voltage group (5000 primary + 5001 220V member)
            AdsProductGroup(
                id=1,
                company_id=1,
                code="VOLT-AF12L",
                name="Air Fryer 12L (127V/220V)",
                channel="Shopee",
                allocation_rule="by_revenue",
                status="active",
            ),
            AdsProductGroupItem(
                id=1,
                company_id=1,
                group_id=1,
                product_sku="5000",
                is_primary=True,
                allocation_weight=50.0,
            ),
            AdsProductGroupItem(
                id=2,
                company_id=1,
                group_id=1,
                product_sku="5001",
                is_primary=False,
                allocation_weight=50.0,
            ),
            # Protected imported row from Shopee report + isolated Novoon row
            AdSpend(
                id=10,
                company_id=1,
                spend_date=date(2026, 11, 13),
                channel="Shopee",
                product_sku="5000",
                spent=74.25,
                revenue=1364.70,
                orders_with_ads=1,
                total_orders=1,
                import_managed=True,
            ),
            AdSpend(
                id=11,
                company_id=1,
                spend_date=date(2026, 11, 13),
                channel="Mercado Livre",
                product_sku="5000",
                spent=50.0,
                revenue=500.0,
                orders_with_ads=1,
                total_orders=1,
            ),
            AdSpend(
                id=99,
                company_id=2,
                spend_date=date(2026, 11, 13),
                channel="Shopee",
                product_sku="9000",
                spent=200.0,
                revenue=2000.0,
            ),
        ])
        await db.commit()

    @asynccontextmanager
    async def integrated_lifespan(target_app: FastAPI):
        async with AsyncExitStack() as stack:
            mcp_subapp = getattr(target_app.state, "mcp_subapp", None)
            if mcp_subapp is not None:
                await stack.enter_async_context(mcp_subapp.router.lifespan_context(mcp_subapp))
            yield

    app = FastAPI(lifespan=integrated_lifespan)
    app.add_middleware(auth_middleware.CompanyMiddleware)
    app.include_router(bot_query_router)
    configure_integrated_mcp(app)

    def make_token(subject: str, *, scope: str) -> str:
        claims = {
            "sub": subject,
            "iss": auth_middleware.CLERK_ISSUER,
            "exp": int(time.time()) + 300,
            "client_id": client_id,
            "scope": scope,
            "aud": mcp_url,
        }
        return jwt.encode(claims, signing_key, algorithm="RS256", headers={"kid": "synthetic"})

    asgi_transport = httpx.ASGITransport(app=app)
    try:
        async with integrated_lifespan(app):
            # 1. Read-only OAuth token can inspect dashboard/grid/groups/guidance, but is blocked from writing
            async with httpx.AsyncClient(
                transport=asgi_transport,
                headers={"Authorization": f"Bearer {make_token('clerk-animo', scope='pareto:read')}"},
            ) as ro_client:
                async with streamable_http_client(mcp_url, http_client=ro_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()

                        denied_upsert = await client.call_tool(
                            "pareto_marketing_spend_upsert",
                            {
                                "mode": "daily",
                                "entries": [
                                    {
                                        "spend_date": "2026-11-14",
                                        "channel": "Shopee",
                                        "product_sku": "5000",
                                        "spent": 50.0,
                                    }
                                ],
                            },
                        )
                        assert denied_upsert.structured_content["error_code"] == "insufficient_scope"

                        denied_delete = await client.call_tool(
                            "pareto_marketing_spend_delete",
                            {"spend_id": 10},
                        )
                        assert denied_delete.structured_content["error_code"] == "insufficient_scope"

                        denied_group = await client.call_tool(
                            "pareto_marketing_group_manage",
                            {"action": "create_group", "payload": {"code": "BLK", "name": "Blocked"}},
                        )
                        assert denied_group.structured_content["error_code"] == "insufficient_scope"

                        denied_reprocess = await client.call_tool(
                            "pareto_marketing_reprocess",
                            {"start_date": "2026-11-13", "end_date": "2026-11-13"},
                        )
                        assert denied_reprocess.structured_content["error_code"] == "insufficient_scope"

                        # Tenant isolation: Animo user must not read Novoon marketing dashboard
                        denied_novoon = await client.call_tool(
                            "pareto_marketing_dashboard_get",
                            {"start_date": "2026-11-13", "end_date": "2026-11-13", "company_slug": "novoon"},
                        )
                        assert denied_novoon.structured_content["status_code"] == 403

                        dash = await client.call_tool(
                            "pareto_marketing_dashboard_get",
                            {
                                "start_date": "2026-11-13",
                                "end_date": "2026-11-13",
                                "channel": "Shopee",
                                "product_sku": "5001",
                            },
                        )
                        assert "period_totals" in dash.structured_content, dash.structured_content
                        period_totals = dash.structured_content["period_totals"]
                        assert period_totals["spend"] == pytest.approx(74.25)
                        assert period_totals["pareto_ads_revenue"] == pytest.approx(955.49)
                        assert period_totals["total_sales_revenue"] == pytest.approx(955.49)
                        assert period_totals["platform_ads_revenue"] == pytest.approx(1364.70)
                        assert period_totals["acos"] == pytest.approx(7.8, abs=0.05)
                        assert period_totals["platform_orders_with_ads"] == period_totals["orders_with_ads"] == 1
                        assert period_totals["erp_orders_count"] == period_totals["total_orders"] == 1
                        assert dash.structured_content["dashboard_kpis"]["scope"] == "filtered"
                        assert dash.structured_content["dashboard_kpis"]["total_spent"] == pytest.approx(74.25)
                        assert dash.structured_content["dashboard_kpis"]["acos"] == pytest.approx(7.8, abs=0.05)
                        assert dash.structured_content["company_dashboard_kpis"]["scope"] == "company"
                        assert dash.structured_content["company_dashboard_kpis"]["total_spent"] == pytest.approx(124.25)
                        assert dash.structured_content["company_dashboard_kpis"]["total_sales_revenue"] == pytest.approx(1455.49)
                        assert "orders_with_ads" in dash.structured_content["metrics_basis"]

                        # Channel-level pareto_query and /marketing agree on freight-inclusive ERP revenue
                        pq_shopee = await client.call_tool(
                            "pareto_query",
                            {"start_date": "2026-11-13", "end_date": "2026-11-13", "channel": "Shopee"},
                        )
                        assert pq_shopee.structured_content["sales"]["revenue"] == pytest.approx(955.49)
                        assert pq_shopee.structured_content["ads"]["pareto_attributed_revenue"] == pytest.approx(955.49)

            # 2. Read+Write OAuth token manages groups, upserts daily spend, reprocesses snapshots, enforces import_managed guard, and audits
            async with httpx.AsyncClient(
                transport=asgi_transport,
                headers={"Authorization": f"Bearer {make_token('clerk-animo', scope='pareto:read pareto:write')}"},
            ) as rw_client:
                async with streamable_http_client(mcp_url, http_client=rw_client) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as client:
                        await client.initialize()

                        created_group = await client.call_tool(
                            "pareto_marketing_group_manage",
                            {
                                "action": "create_group",
                                "payload": {
                                    "code": "GRP-AF12L",
                                    "name": "Campanha Air Fryer",
                                    "channel": "Shopee",
                                    "status": "active",
                                },
                            },
                        )
                        group_id = created_group.structured_content["data"]["id"]
                        assert created_group.structured_content["data"]["name"] == "Campanha Air Fryer"

                        added_item = await client.call_tool(
                            "pareto_marketing_group_manage",
                            {
                                "action": "add_item",
                                "group_id": group_id,
                                "payload": {"product_sku": "5000", "allocation_weight": 100.0, "is_primary": True},
                            },
                        )
                        assert added_item.structured_content["data"]["product_sku"] == "5000"

                        groups_list = await client.call_tool(
                            "pareto_marketing_groups_list",
                            {"channel": "shopee", "status": "active"},
                        )
                        by_id = {g["id"]: g for g in groups_list.structured_content["groups"]}
                        assert group_id in by_id
                        assert by_id[group_id]["items"][0]["product_sku"] == "5000"

                        upserted = await client.call_tool(
                            "pareto_marketing_spend_upsert",
                            {
                                "mode": "daily",
                                "entries": [
                                    {
                                        "spend_date": "2026-11-14",
                                        "channel": "Shopee",
                                        "product_sku": "5000",
                                        "spent": 60.0,
                                        "revenue": 1000.0,
                                    }
                                ],
                            },
                        )
                        assert upserted.structured_content["count"] == 1
                        manual_spend_id = upserted.structured_content["records"][0]["id"]

                        grid = await client.call_tool(
                            "pareto_marketing_grid_get",
                            {
                                "start_date": "2026-11-13",
                                "end_date": "2026-11-14",
                                "channel": "SHOPEE",
                            },
                        )
                        assert grid.structured_content["totals"]["spend"] == pytest.approx(134.25)
                        assert grid.structured_content["totals"]["pareto_ads_revenue"] == pytest.approx(955.49)
                        assert grid.structured_content["totals"]["total_sales_revenue"] == pytest.approx(955.49)
                        assert grid.structured_content["totals"]["platform_ads_revenue"] == pytest.approx(2364.70)

                        reprocessed = await client.call_tool(
                            "pareto_marketing_reprocess",
                            {
                                "start_date": "2026-11-13",
                                "end_date": "2026-11-14",
                                "rebuild_snapshots": True,
                                "rebuild_safety_profiles": True,
                                "window_days": 30,
                            },
                        )
                        assert reprocessed.structured_content["snapshots_count"] >= 1
                        assert reprocessed.structured_content["safety_profiles_count"] >= 1

                        guidance = await client.call_tool(
                            "pareto_marketing_guidance_get",
                            {
                                "sku": "5000",
                                "channel": "geral",
                                "include_safety_profiles": True,
                                "include_daily_snapshots": True,
                                "start_date": "2026-11-13",
                                "end_date": "2026-11-14",
                                "window_days": 30,
                            },
                        )
                        assert guidance.structured_content["sku"] == "5000"
                        assert len(guidance.structured_content["guidance"]) == 1
                        assert len(guidance.structured_content["safety_profiles"]) >= 1
                        assert len(guidance.structured_content["daily_snapshots"]) >= 1

                        exported_excel = await client.call_tool(
                            "pareto_marketing_excel_export",
                            {
                                "start_date": "2026-11-13",
                                "end_date": "2026-11-14",
                            },
                        )
                        excel_payload = exported_excel.structured_content
                        assert excel_payload["filename"] == "Ads 13-11 a 14-11 Geral.xlsx"
                        assert "file_base64" not in excel_payload
                        assert excel_payload["download_url"].startswith(
                            f"{origin}/api/v1/bot-query/marketing/export-excel/download/"
                        )
                        assert excel_payload["download_url"].endswith("/Ads_13-11_a_14-11_Geral.xlsx")
                        assert excel_payload["period_summary"]["totals"]["spent"] >= 0
                        assert excel_payload["current_month_summary"]["totals"]["spent"] >= 0
                        assert excel_payload["sheets"] == [
                            "Dados",
                            "Geral",
                            "Shopee",
                            "Mercado Livre",
                            "TikTok",
                            "Mês - Por Canal",
                            "Mês - Por Produto",
                        ]
                        assert excel_payload["rows_count"] >= 1

                        # Download URL works without Authorization header via signed token
                        async with httpx.AsyncClient(transport=asgi_transport) as anon_client:
                            dl_resp = await anon_client.get(excel_payload["download_url"])
                            assert dl_resp.status_code == 200
                            assert "spreadsheetml" in dl_resp.headers["content-type"]
                            assert len(dl_resp.content) == excel_payload["size_bytes"]

                            bad_dl_resp = await anon_client.get(
                                f"{origin}/api/v1/bot-query/marketing/export-excel/download/invalid.tampered.token/file.xlsx",
                            )
                            assert bad_dl_resp.status_code == 401

                        import io as _io, openpyxl as _openpyxl
                        wb = _openpyxl.load_workbook(_io.BytesIO(dl_resp.content))
                        assert wb.sheetnames == excel_payload["sheets"]
                        assert wb["Dados"].sheet_state == "hidden"
                        assert wb["Geral"].cell(row=1, column=1).value == "🔽 SELECIONE O DIA:"

                        binary_resp = await rw_client.get(
                            f"{origin}/api/v1/bot-query/marketing/export-excel",
                            params={"start_date": "2026-11-13", "end_date": "2026-11-14", "response_format": "binary"},
                            headers={"x-company-slug": "animoshop"},
                        )
                        assert binary_resp.status_code == 200
                        assert "spreadsheetml" in binary_resp.headers["content-type"]
                        assert len(binary_resp.content) == excel_payload["size_bytes"]

                        # Deleting an imported Shopee row without confirm_import_managed must fail with 400
                        blocked_import_del = await client.call_tool(
                            "pareto_marketing_spend_delete",
                            {"spend_id": 10, "confirm_import_managed": False},
                        )
                        assert blocked_import_del.structured_content["status_code"] == 400

                        # Deleting manual row succeeds
                        deleted_manual = await client.call_tool(
                            "pareto_marketing_spend_delete",
                            {"spend_id": manual_spend_id},
                        )
                        assert deleted_manual.structured_content["deleted_count"] == 1

            async with sessions() as db:
                audits = (
                    await db.execute(
                        select(AuditEvent).where(
                            AuditEvent.company_id == 1,
                            AuditEvent.action.like("mcp.marketing.%"),
                        )
                    )
                ).scalars().all()
                assert {(a.actor_type, a.source_client, a.action) for a in audits} == {
                    ("agent", "mcp", "mcp.marketing.create_group"),
                    ("agent", "mcp", "mcp.marketing.add_item"),
                    ("agent", "mcp", "mcp.marketing.spend_upserted"),
                    ("agent", "mcp", "mcp.marketing.reprocessed"),
                    ("agent", "mcp", "mcp.marketing.spend_deleted"),
                }
                novoon_spend = (await db.execute(select(AdSpend).where(AdSpend.company_id == 2))).scalars().all()
                assert len(novoon_spend) == 1
                assert novoon_spend[0].spent == 200.0
    finally:
        await engine.dispose()
        auth_middleware._user_auth_cache.clear()
        auth_middleware._company_auth_cache.clear()





