from io import BytesIO
from datetime import datetime

import pytest
from fastapi import HTTPException
from openpyxl import Workbook
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import select

from app.core.company import Company
from app.modules.romaneio.models import RomaneioEvidence, RomaneioImportBatch, RomaneioItem
from app.modules.romaneio.parser import parse_shopee
from app.modules.romaneio.service import import_shopee


def workbook(headers, rows):
    book = Workbook()
    book.active.append(headers)
    for row in rows:
        book.active.append(row)
    out = BytesIO()
    book.save(out)
    return out.getvalue()


def test_return_refund_ooxml_even_when_named_xls():
    data = workbook(
        ["ID da Devolução", "ID do pedido", "SKU da Variação", "Solução para Retorno e Reembolso", "Status da Devolução / Reembolso", "Quantia total de reembolsos"],
        [["r1", "p1", 123.0, "Retorno e Reembolso", "Em andamento", "R$252,61"],
         ["r2", "p2", "456", "Apenas reembolso", "Em andamento", "R$-33,59"]],
    )
    assert data.startswith(b"PK\x03\x04")
    parsed = parse_shopee(data)
    assert parsed["source_type"] == "return_refund"
    assert parsed["items"][0]["sku"] == "123"
    assert parsed["items"][0]["refund_amount"] == 252.61
    assert parsed["items"][1]["refund_amount"] == -33.59
    assert [item["expects_physical_return"] for item in parsed["items"]] == [True, False]


def test_failed_delivery():
    data = workbook(["ID do pedido", "Número de referência SKU", "Estado de Entrega Não Concluída"], [["p1", "123", "Em andamento"]])
    parsed = parse_shopee(data)
    assert parsed["source_type"] == "failed_delivery"
    assert parsed["items"][0]["expects_physical_return"]


def test_private_evidence_storage(monkeypatch):
    from pathlib import Path
    from app.modules.romaneio.service import get_upload_root

    public = (Path(__file__).resolve().parents[1] / 'uploads').resolve()
    monkeypatch.delenv('ROMANEIO_UPLOAD_DIR', raising=False)
    assert not get_upload_root().is_relative_to(public)
    monkeypatch.setenv('ROMANEIO_UPLOAD_DIR', str(public / 'romaneio'))
    with pytest.raises(RuntimeError):
        get_upload_root()


@pytest.mark.parametrize("headers, row, expected", [
    (["Valor pago pelo comprador", "Subtotal do produto", "Preço acordado", "Valor Total"], [0, 42, 30, 0], 42),
    (["Subtotal do produto", "Preço acordado", "Valor Total"], [0, 30, 0], 30),
    (["Valor pago pelo comprador", "Subtotal do produto", "Valor Total"], [50, 42, 0], 50),
    (["Valor Total"], [0], 0),
])
def test_order_amount_fallback(headers, row, expected):
    data = workbook(["ID do pedido", "Número de referência SKU", "Estado de Entrega Não Concluída", *headers],
                    [["p1", "123", "Em andamento", *row]])
    assert parse_shopee(data)["items"][0]["order_paid_amount"] == expected


def test_cancellations_filter_and_reason():
    data = workbook(["ID do pedido", "Número de referência SKU", "Cancelar Motivo", "Tempo de Envio", "Returned quantity"], [
        ["p1", "1", "Pedido não pago", None, 0],
        ["p2", "2", "Cancelado. Motivo : Entrega mal sucedida", "2026-11-12 16:12", 0],
        ["p3", "3", "Cancelado. Motivo : Pacote perdido em trânsito.", None, 0],
    ])
    parsed = parse_shopee(data)
    assert parsed["source_type"] == "cancelled"
    assert parsed["skipped_summary"] == {"Pedido não pago": 1}
    assert [item["expects_physical_return"] for item in parsed["items"]] == [True, False]


@pytest.mark.parametrize("data", [b"", b"not an excel file", b"PK\x03\x04corrupt", workbook(["Unknown"], [["value"]])], ids=["empty", "biff", "corrupt", "unknown-layout"])
def test_invalid_files_are_422(data):
    with pytest.raises(HTTPException) as exc:
        parse_shopee(data)
    assert exc.value.status_code == 422


@pytest.mark.asyncio
async def test_merge_preserves_manual_review_and_evidence():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        for table in (Company.__table__, RomaneioImportBatch.__table__, RomaneioItem.__table__, RomaneioEvidence.__table__):
            await conn.run_sync(table.create)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as session:
        session.add(Company(id=1, slug="test", name="Test", erp_server="test", erp_database="test", erp_user="test", erp_password="test", schema_name="public"))
        first = workbook(["ID da Devolução", "ID do pedido", "SKU da Variação", "Solução para Retorno e Reembolso"], [["r1", "p1", "123", "Apenas reembolso"]])
        second = workbook(["ID do pedido", "Número de referência SKU", "Estado de Entrega Não Concluída"], [["p1", "123", "Em andamento"]])
        await import_shopee(session, 1, "first.xls", first, "user_1")
        item = (await session.execute(select(RomaneioItem))).scalars().one()
        item.validation_status = "valid"
        item.lisa_status = "received"
        item.validation_notes = "Conferido"
        session.add(RomaneioEvidence(company_id=1, item_id=item.id, kind="other", file_name="e.pdf", stored_name="e.pdf", mime_type="application/pdf", size_bytes=1))
        batch = await import_shopee(session, 1, "second.xlsx", second, "user_1")
        assert batch.updated_rows == 1
        assert item.expects_physical_return is True
        assert item.validation_status == "valid" and item.lisa_status == "received"
        assert item.validation_notes == "Conferido"
        assert (await session.execute(select(RomaneioEvidence))).scalars().one().item_id == item.id
        assert item.source_types_json == '["failed_delivery", "return_refund"]'
    await engine.dispose()


@pytest.mark.asyncio
async def test_merge_preserves_explicit_lisa_choice_and_positive_order_amount():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        for table in (Company.__table__, RomaneioImportBatch.__table__, RomaneioItem.__table__, RomaneioEvidence.__table__):
            await conn.run_sync(table.create)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as session:
        session.add(Company(id=1, slug="test", name="Test", erp_server="test", erp_database="test", erp_user="test", erp_password="test", schema_name="public"))
        first = workbook(["ID da Devolução", "ID do pedido", "SKU da Variação", "Solução para Retorno e Reembolso", "Valor pago pelo comprador"], [["r1", "p1", "123", "Apenas reembolso", 75]])
        second = workbook(["ID do pedido", "Número de referência SKU", "Estado de Entrega Não Concluída", "Valor Total"], [["p1", "123", "Em andamento", 0]])
        await import_shopee(session, 1, "first.xls", first, "clerk_user")
        item = (await session.execute(select(RomaneioItem))).scalars().one()
        item.lisa_status = "not_applicable"
        item.lisa_updated_by = "clerk_user"
        item.lisa_updated_at = datetime(2026, 12, 1)
        await import_shopee(session, 1, "second.xlsx", second, "clerk_user")
        assert item.expects_physical_return is True
        assert item.lisa_status == "not_applicable"
        assert item.order_paid_amount == 75
        assert item.lisa_updated_by == "clerk_user"
    await engine.dispose()

@pytest.mark.asyncio
async def test_api_end_to_end_isolated(tmp_path, monkeypatch):
    from app.modules.organization.authorization import CapabilityGrant, EffectiveAccess
    from fastapi import FastAPI, Request
    from httpx import ASGITransport, AsyncClient
    from openpyxl import load_workbook
    from app.core.dependencies import get_tenant_db
    from app.modules.audit.models import AuditEvent
    from app.modules.romaneio import router as routes

    monkeypatch.setenv('ROMANEIO_UPLOAD_DIR', str(tmp_path))
    engine = create_async_engine('sqlite+aiosqlite:///:memory:')
    async with engine.begin() as conn:
        for table in (Company.__table__, RomaneioImportBatch.__table__, RomaneioItem.__table__, RomaneioEvidence.__table__, AuditEvent.__table__):
            await conn.run_sync(table.create)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async def db():
        async with sessions() as session:
            yield session
    app = FastAPI()
    @app.middleware('http')
    async def tenant(request: Request, call_next):
        company_id = int(request.headers.get('x-company', '1'))
        request.state.company = {'id': company_id}
        role = request.headers.get('x-role', 'manage')
        grants = [CapabilityGrant('operations.view')] if role in {'view', 'manage'} else []
        if role == 'manage':
            grants.append(CapabilityGrant('operations.manage'))
        if role != 'anonymous':
            request.state.user = {'id': 'user_1'}
            request.state._task_actor = {
                'id': 'user_1', '_company_id': company_id, 'role': 'user',
                'organization_access': EffectiveAccess('user_1', company_id, grants),
            }
        return await call_next(request)
    app.dependency_overrides[get_tenant_db] = db
    app.include_router(routes.router, prefix='/api/v1/romaneio')
    base = '/api/v1/romaneio'
    first = workbook(['ID da Devolução', 'ID do pedido', 'SKU da Variação', 'Solução para Retorno e Reembolso', 'Quantia total de reembolsos'], [['r1', 'p1', '123', 'Retorno e Reembolso', 25], ['r2', 'p2', '456', 'Apenas reembolso', 10]])
    second = workbook(['ID do pedido', 'Número de referência SKU', 'Estado de Entrega Não Concluída'], [['p1', '123', 'Em andamento']])
    third = workbook(['ID do pedido', 'Número de referência SKU', 'Cancelar Motivo', 'Tempo de Envio'], [['p3', '789', 'Entrega mal sucedida', '2026-11-12 16:12']])
    async with AsyncClient(transport=ASGITransport(app=app), base_url='http://test') as client:
        files = [('files', ('return_refund.xls', first)), ('files', ('failed_delivery.xlsx', second)), ('files', ('cancelled.xlsx', third))]
        response = await client.post(base+'/imports/shopee', files=files)
        assert response.status_code == 200, response.text
        assert (response.json()['total_files'], response.json()['total_imported'], response.json()['total_updated']) == (3, 3, 1)
        assert len((await client.get(base+'/imports')).json()) == 3
        listing = (await client.get(base+'/items', params={'q': 'p1'})).json()
        assert listing['total'] == 1
        item = listing['items'][0]; item_id = item['id']
        assert sorted(item['source_types']) == ['failed_delivery', 'return_refund']
        for params, total in [({'source_type': 'failed_delivery'}, 1), ({'source_type': 'delivery'}, 0), ({'validation_status': 'pending'}, 2), ({'lisa_status': 'not_applicable'}, 1), ({'expects_physical_return': 'false'}, 1), ({'has_evidence': 'false'}, 3)]:
            response = await client.get(base+'/items', params=params)
            assert response.status_code == 200, response.text
            assert response.json()['total'] == total, (params, response.text)
        response = await client.patch(f'{base}/items/{item_id}', json={'validation_status': 'valid', 'revised_reason': 'Defeito', 'validation_notes': 'Conferido', 'lisa_status': 'received'})
        assert response.status_code == 200, response.text
        item = response.json()
        assert item['validated_by'] == item['lisa_updated_by'] == 'user_1'
        assert item['validated_at'].endswith('Z') and item['lisa_updated_at'].endswith('Z')
        response = await client.patch(f'{base}/items/{item_id}', json={'lisa_received_at': '2026-12-01T11:00:00-03:00'})
        assert response.json()['lisa_received_at'] == '2026-12-01T14:00:00Z'
        assert (await client.get(base+'/items', params={'reason': 'Defeito'})).json()['total'] == 1
        response = await client.post(f'{base}/items/{item_id}/evidences', files={'file': ('foto.png', b'picture', 'image/png')})
        assert response.status_code == 200, response.text
        evidence_id = response.json()['id']
        assert (await client.get(f'{base}/evidences/{evidence_id}/file')).content == b'picture'
        assert (await client.get(base+'/items', params={'has_evidence': 'true'})).json()['total'] == 1
        summary = (await client.get(base+'/summary')).json()
        assert (summary['total_items'], summary['physical_return_count'], summary['no_physical_return_count']) == (3, 2, 1)
        assert summary['total_refund_amount'] == 35 and summary['with_evidence_count'] == 1
        assert summary['without_evidence_physical_count'] == 1
        assert any(r['reason'] == 'Defeito' and r['count'] == 1 for r in summary['reasons_breakdown'])
        assert (await client.get(f'{base}/items/{item_id}')).json()['evidence_count'] == 1
        for file in [('bad.exe', b'x', 'image/png'), ('bad.png', b'x', 'image/jpeg'), ('big.png', b'x' * (10*1024*1024+1), 'image/png')]:
            assert (await client.post(f'{base}/items/{item_id}/evidences', files={'file': file})).status_code in (400, 413, 422)
        assert (await client.get(base+'/items', headers={'x-company': '2'})).json()['total'] == 0
        for method, url in [('get', f'{base}/items/{item_id}'), ('get', f'{base}/evidences/{evidence_id}/file'), ('delete', f'{base}/evidences/{evidence_id}')]:
            assert (await getattr(client, method)(url, headers={'x-company': '2'})).status_code == 404
        for path in ['/summary', '/items', '/export']:
            assert (await client.get(base+path, headers={'x-role': 'view'})).status_code == 200
            assert (await client.get(base+path, headers={'x-role': 'none'})).status_code == 403
        assert (await client.get(f'{base}/evidences/{evidence_id}/file', headers={'x-role':'anonymous'})).status_code == 401
        assert (await client.post(base+'/imports/shopee', files=files, headers={'x-role': 'view'})).status_code == 403
        assert (await client.patch(f'{base}/items/{item_id}', json={'validation_status':'pending'}, headers={'x-role':'view'})).status_code == 403
        assert (await client.post(f'{base}/items/{item_id}/evidences', files={'file': ('a.png', b'a', 'image/png')}, headers={'x-role':'view'})).status_code == 403
        assert (await client.delete(f'{base}/evidences/{evidence_id}', headers={'x-role':'view'})).status_code == 403
        csv = await client.get(base+'/export?format=csv'); assert csv.content.startswith(b'\xef\xbb\xbf') and b'p1' in csv.content
        xlsx = await client.get(base+'/export?format=xlsx'); assert load_workbook(BytesIO(xlsx.content)).active.max_row == 4
        assert (await client.post(base+'/imports/shopee', files=[('files', ('again.xlsx', second))])).status_code == 200
        item = (await client.get(f'{base}/items/{item_id}')).json()
        assert item['validation_status'] == 'valid' and item['lisa_status'] == 'received' and item['revised_reason'] == 'Defeito'
        changed = workbook(['ID da Devolução', 'ID do pedido', 'SKU da Variação', 'Solução para Retorno e Reembolso', 'Status da Devolução / Reembolso'], [
            ['r2', 'p2', '456', 'Retorno e Reembolso', 'Em devolução']])
        cancelled = workbook(['ID da Devolução', 'ID do pedido', 'SKU da Variação', 'Solução para Retorno e Reembolso', 'Status da Devolução / Reembolso'], [
            ['r2', 'p2', '456', 'Retorno e Reembolso', 'Solicitação cancelada pelo comprador']])
        for data, expected in [(changed, True), (cancelled, False)]:
            assert (await client.post(base+'/imports/shopee', files=[('files', ('status.xls', data))])).status_code == 200
            updated = (await client.get(base+'/items', params={'q': 'p2'})).json()['items'][0]
            assert updated['expects_physical_return'] is expected
        await client.patch(f"{base}/items/{updated['id']}", json={'validation_status': 'not_applicable', 'validation_notes': '=1+1'})
        assert (await client.post(base+'/imports/shopee', files=[('files', ('again.xls', changed))])).status_code == 200
        assert (await client.get(f"{base}/items/{updated['id']}")).json()['validation_status'] == 'not_applicable'
        exported = await client.get(base+'/export', params={'q': 'p2', 'format': 'xlsx'})
        sheet = load_workbook(BytesIO(exported.content)).active
        assert sheet.max_row == 2 and any(cell.value == '=1+1' and cell.data_type == 's' for cell in sheet[2])
        exported = await client.get(base+'/export', params={'q': 'p2', 'format': 'csv'})
        assert b"'=1+1" in exported.content and b'p1' not in exported.content
        assert (await client.delete(f'{base}/evidences/{evidence_id}')).status_code == 204
        assert not list(tmp_path.rglob('*.png'))
        async with sessions() as session:
            events = (await session.execute(select(AuditEvent))).scalars().all()
            assert {'romaneio.import_completed', 'romaneio.item_updated', 'romaneio.evidence_uploaded', 'romaneio.evidence_deleted'} <= {e.action for e in events}
            assert all('buyer_return_notes' not in (e.metadata_json or '') for e in events)
            assert (await session.execute(select(RomaneioEvidence))).scalars().all() == []
    await engine.dispose()
