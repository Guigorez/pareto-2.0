from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.capability_guard import require_capability
from app.core.dependencies import get_tenant_db
from app.modules.audit.service import record_audit_event
from . import service
from .schemas import (EvidenceKind, LisaStatus, ValidationStatus, RomaneioImportBatchResponse,
    RomaneioMultiImportResponse, RomaneioItemListResponse, RomaneioItemDetailResponse,
    RomaneioItemUpdateRequest, RomaneioSummaryResponse, RomaneioEvidenceResponse)

router = APIRouter()


def filters(q: str | None = None, source_type: str | None = None, validation_status: ValidationStatus | None = None,
            lisa_status: LisaStatus | None = None, expects_physical_return: bool | None = None,
            has_evidence: bool | None = None, reason: str | None = None,
            date_from: date | None = None, date_to: date | None = None):
    return locals()


def audit(session, company_id, actor, action, entity_id, metadata):
    record_audit_event(session, company_id=company_id, actor_type='user', actor_id=str(actor['id']),
                       action=action, entity_type='romaneio', entity_id=entity_id, metadata=metadata)


@router.post('/imports/shopee', response_model=RomaneioMultiImportResponse)
async def import_files(request: Request, files: list[UploadFile] = File(...), session: AsyncSession = Depends(get_tenant_db)):
    actor = await require_capability(request, session, 'operations.manage', allow_any_active_team=True)
    company_id = request.state.company['id']
    batches = await service.import_shopee_files(session, company_id, [(f.filename or '', await f.read()) for f in files], str(actor['id']))
    for b in batches:
        audit(session, company_id, actor, 'romaneio.import_completed', b.id, {k: getattr(b, k) for k in ('source_type', 'imported_rows', 'updated_rows', 'skipped_rows')} | {'batch_id': b.id})
    await session.commit()
    return {'batches': [service.batch_data(b) for b in batches], 'total_files': len(batches), 'total_rows': sum(b.total_rows for b in batches), 'total_imported': sum(b.imported_rows for b in batches), 'total_updated': sum(b.updated_rows for b in batches), 'total_skipped': sum(b.skipped_rows for b in batches)}


@router.get('/imports', response_model=list[RomaneioImportBatchResponse])
async def batches(request: Request, limit: int = Query(50, ge=1, le=500), session: AsyncSession = Depends(get_tenant_db)):
    await require_capability(request, session, 'operations.view', allow_any_active_team=True)
    return [service.batch_data(b) for b in await service.list_batches(session, request.state.company['id'], limit)]


@router.get('/summary', response_model=RomaneioSummaryResponse)
async def summary(request: Request, session: AsyncSession = Depends(get_tenant_db)):
    await require_capability(request, session, 'operations.view', allow_any_active_team=True)
    return await service.get_summary(session, request.state.company['id'])


@router.get('/items', response_model=RomaneioItemListResponse)
async def items(request: Request, skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=500), params: dict = Depends(filters), session: AsyncSession = Depends(get_tenant_db)):
    await require_capability(request, session, 'operations.view', allow_any_active_team=True)
    return await service.list_items(session, request.state.company['id'], skip=skip, limit=limit, **params)


@router.get('/items/{item_id}', response_model=RomaneioItemDetailResponse)
async def detail(item_id: int, request: Request, session: AsyncSession = Depends(get_tenant_db)):
    await require_capability(request, session, 'operations.view', allow_any_active_team=True)
    return await service.get_item_detail(session, request.state.company['id'], item_id)


@router.patch('/items/{item_id}', response_model=RomaneioItemDetailResponse)
async def update(item_id: int, payload: RomaneioItemUpdateRequest, request: Request, session: AsyncSession = Depends(get_tenant_db)):
    actor = await require_capability(request, session, 'operations.manage', allow_any_active_team=True)
    company_id = request.state.company['id']
    before = await service.get_item_detail(session, company_id, item_id)
    item = await service.update_item(session, company_id, item_id, payload, str(actor['id']))
    # Free-form notes, reasons and references may contain buyer information.
    keys = payload.model_fields_set & {'validation_status', 'lisa_status', 'lisa_received_at'}
    def _audit_val(v): return v.isoformat() if hasattr(v, 'isoformat') else v
    audit(session, company_id, actor, 'romaneio.item_updated', item_id, {'order_id': item.order_id, 'sku': item.sku, 'before': {k: _audit_val(before[k]) for k in keys}, 'after': {k: _audit_val(getattr(item, k)) for k in keys}})
    detail = await service.get_item_detail(session, company_id, item_id)
    await session.commit()
    return detail


@router.post('/items/{item_id}/evidences', response_model=RomaneioEvidenceResponse)
async def upload(item_id: int, request: Request, file: UploadFile = File(...), kind: EvidenceKind = Form('buyer_photo'), caption: str | None = Form(None), session: AsyncSession = Depends(get_tenant_db)):
    actor = await require_capability(request, session, 'operations.manage', allow_any_active_team=True)
    company_id = request.state.company['id']
    evidence = await service.add_evidence(session, company_id, item_id, filename=file.filename or '', content_type=file.content_type, data=await file.read(service.MAX_EVIDENCE_BYTES + 1), kind=kind, caption=caption, actor_id=str(actor['id']))
    audit(session, company_id, actor, 'romaneio.evidence_uploaded', evidence.id, {k: getattr(evidence, k) for k in ('item_id', 'kind', 'mime_type', 'size_bytes')} | {'evidence_id': evidence.id})
    try: await session.commit()
    except Exception:
        service._safe_path(company_id, evidence).unlink(missing_ok=True)
        raise
    return service.evidence_data(evidence)


@router.get('/evidences/{evidence_id}/file')
async def evidence_file(evidence_id: int, request: Request, session: AsyncSession = Depends(get_tenant_db)):
    await require_capability(request, session, 'operations.view', allow_any_active_team=True)
    path, evidence = await service.get_evidence_file(session, request.state.company['id'], evidence_id)
    return FileResponse(path, media_type=evidence.mime_type, filename=evidence.file_name)


@router.delete('/evidences/{evidence_id}', status_code=204)
async def delete(evidence_id: int, request: Request, session: AsyncSession = Depends(get_tenant_db)):
    actor = await require_capability(request, session, 'operations.manage', allow_any_active_team=True)
    company_id = request.state.company['id']
    evidence = await service.delete_evidence(session, company_id, evidence_id)
    path = service._safe_path(company_id, evidence)
    audit(session, company_id, actor, 'romaneio.evidence_deleted', evidence_id, {k: getattr(evidence, k) for k in ('item_id', 'kind', 'mime_type', 'size_bytes')} | {'evidence_id': evidence_id})
    await session.commit()
    path.unlink(missing_ok=True)
    return Response(status_code=204)


@router.get('/export')
async def export(request: Request, format: Literal['csv', 'xlsx'] = Query('csv'), params: dict = Depends(filters), session: AsyncSession = Depends(get_tenant_db)):
    await require_capability(request, session, 'operations.view', allow_any_active_team=True)
    content, media_type, filename = await service.export_items(session, request.state.company['id'], fmt=format, **params)
    return Response(content, media_type=media_type, headers={'Content-Disposition': f'attachment; filename="{filename}"'})
