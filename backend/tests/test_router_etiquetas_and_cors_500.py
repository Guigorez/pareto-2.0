import datetime
import io
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from openpyxl import Workbook

from app.main import (
    CORS_ALLOW_ORIGINS,
    CORS_ALLOW_ORIGIN_REGEX,
    _allowed_cors_origin,
    global_exception_handler,
)
from app.modules.purchase.router_etiquetas import exportar_etiquetas


def _build_shopee_xlsx(order_ids: list[str]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.append([
        "ID do pedido",
        "Status do pedido",
        "Número de rastreamento",
        "Nome do Produto",
        "Número de referência SKU",
    ])
    for order_id in order_ids:
        ws.append([order_id, "Concluído", "", "Produto Teste", "SKU-1"])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _base_row(**overrides):
    row = {
        "SEUPEDIDO": "PED-001",
        "Número": "1001",
        "Origem": "SHOPEE",
        "Data": datetime.datetime(2026, 11, 5, 10, 30, 0),
        "Nome Cliente": "CLIENTE TESTE",
        "Mktp Envio": "ENVIADO",
        "has_etiquetas_log": 0,
        "NF_DT_EMISSAO": datetime.datetime(2026, 11, 5, 9, 0, 0),
        "LOGISTICA": 201,
        "COD_RASTREAMENTO": "TRACK-001",
    }
    row.update(overrides)
    return row


@pytest.mark.asyncio
async def test_exportar_etiquetas_guards_null_and_malformed_erp_fields():
    order_ids = [
        "PED-001",
        "PED-002",
        "PED-003",
        "PED-004",
        "PED-005",
        "PED-006",
    ]
    raw_bytes = _build_shopee_xlsx(order_ids)

    mock_request = MagicMock()
    mock_request.state.company = {"id": 1, "slug": "animoshop", "name": "AnimoShop"}

    upload_file = MagicMock()
    upload_file.filename = "shopee_orders.xlsx"
    upload_file.read = AsyncMock(return_value=raw_bytes)

    mock_db = AsyncMock()
    mock_db.add_all = MagicMock()
    mock_db_res = MagicMock()
    mock_db_res.scalars.return_value.all.return_value = []
    mock_db.execute.return_value = mock_db_res

    mock_erp_rows = [
        # Exact crash trigger: Shopee order with blank tracking -> None from SQL Server
        _base_row(
            SEUPEDIDO="PED-001",
            COD_RASTREAMENTO=None,
            Origem=None,
            **{"Mktp Envio": None},
        ),
        # SEUPEDIDO None + date (not datetime) emission
        _base_row(
            SEUPEDIDO=None,
            COD_RASTREAMENTO=None,
            Origem="SHOPEE",
            NF_DT_EMISSAO=datetime.date(2026, 11, 5),
            Data="2026-11-05",
        ),
        # ISO string emission + date Data
        _base_row(
            SEUPEDIDO="PED-003",
            NF_DT_EMISSAO="2026-11-05T15:30:00",
            Data=datetime.date(2026, 11, 5),
        ),
        # Null emission and null Data
        _base_row(
            SEUPEDIDO="PED-004",
            NF_DT_EMISSAO=None,
            Data=None,
        ),
        # Malformed emission and invalid Data
        _base_row(
            SEUPEDIDO="PED-005",
            NF_DT_EMISSAO="not-a-date",
            Data="not-a-date",
        ),
        # Boundary hour 13 -> Tarde, ISO Data string
        _base_row(
            SEUPEDIDO="PED-006",
            NF_DT_EMISSAO=datetime.datetime(2026, 11, 5, 13, 0, 0),
            Data="2026-11-05T08:00:00",
        ),
        # Business rules preserved: CANCELADO and LOGISTICA != 201 are skipped
        _base_row(SEUPEDIDO="PED-CANCEL", **{"Mktp Envio": "CANCELADO"}),
        _base_row(SEUPEDIDO="PED-LOG", LOGISTICA=200),
    ]

    with patch(
        "app.modules.purchase.router_etiquetas.require_procurement_capability",
        new_callable=AsyncMock,
    ), patch("app.core.erp_gateway.query_rows", return_value=mock_erp_rows):
        response = await exportar_etiquetas(
            request=mock_request, file=upload_file, db=mock_db
        )

    assert response["total_uploaded"] == len(order_ids)
    assert response["total_records"] == 6
    records = response["records"]

    rec1 = records[0]
    assert rec1["Número"] == "1001"
    assert rec1["Bloco"] == "Manhã"
    assert rec1["Data"] == "05/11/2026"
    assert rec1["Empresa"] == "AnimoShop"
    assert "COD_RASTREAMENTO" not in rec1

    rec2 = records[1]
    assert rec2["SEUPEDIDO"] is None
    assert rec2["Bloco"] == "Manhã"
    assert rec2["Data"] == "05/11/2026"

    rec3 = records[2]
    assert rec3["Bloco"] == "Tarde"
    assert rec3["Data"] == "05/11/2026"

    rec4 = records[3]
    assert rec4["Bloco"] == "Sem NF"
    assert rec4["Data"] is None

    rec5 = records[4]
    assert rec5["Bloco"] == "Sem NF"
    assert rec5["Data"] == "not-a-date"

    rec6 = records[5]
    assert rec6["Bloco"] == "Tarde"
    assert rec6["Data"] == "05/11/2026"


def _build_cors_test_app() -> FastAPI:
    test_app = FastAPI()
    test_app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ALLOW_ORIGINS,
        allow_origin_regex=CORS_ALLOW_ORIGIN_REGEX,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    test_app.add_exception_handler(Exception, global_exception_handler)

    @test_app.get("/boom")
    async def boom():
        raise RuntimeError("boom")

    return test_app


@pytest.mark.asyncio
async def test_global_exception_handler_preserves_cors_for_allowed_origin():
    test_app = _build_cors_test_app()
    transport = httpx.ASGITransport(app=test_app, raise_app_exceptions=False)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as client:
        response = await client.get(
            "/boom", headers={"Origin": "https://pareto-2-0.vercel.app"}
        )

    assert response.status_code == 500
    assert (
        response.headers.get("access-control-allow-origin")
        == "https://pareto-2-0.vercel.app"
    )
    assert response.headers.get("access-control-allow-credentials") == "true"
    assert response.headers.get("vary") == "Origin"


@pytest.mark.asyncio
async def test_global_exception_handler_omits_cors_for_disallowed_origin():
    test_app = _build_cors_test_app()
    transport = httpx.ASGITransport(app=test_app, raise_app_exceptions=False)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as client:
        response = await client.get(
            "/boom", headers={"Origin": "https://evil.example.com"}
        )

    assert response.status_code == 500
    assert "access-control-allow-origin" not in response.headers


def test_allowed_cors_origin_matches_middleware_rules():
    allowed_request = MagicMock()
    allowed_request.headers = {"origin": "http://localhost:5173"}
    assert _allowed_cors_origin(allowed_request) == "http://localhost:5173"

    disallowed_request = MagicMock()
    disallowed_request.headers = {"origin": "https://evil.example.com"}
    assert _allowed_cors_origin(disallowed_request) is None
