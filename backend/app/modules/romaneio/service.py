"""Import and merge return rows without altering operational decisions."""

import hashlib
import json

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.company import Company
from app.core.time import utcnow
from .models import RomaneioImportBatch, RomaneioItem
from .parser import expects_physical_return, parse_shopee


async def import_shopee(session: AsyncSession, company_id: int, filename: str, data: bytes, actor_id: str):
    parsed = parse_shopee(data)
    batch = RomaneioImportBatch(
        company_id=company_id, source_type=parsed["source_type"], filename=filename,
        file_hash=hashlib.sha256(data).hexdigest(), total_rows=parsed["total_rows"],
        skipped_rows=sum(parsed["skipped_summary"].values()),
        skipped_summary_json=json.dumps(parsed["skipped_summary"], ensure_ascii=False), uploaded_by=actor_id,
    )
    session.add(batch)
    await session.flush()
    for row in parsed["items"]:
        item = (await session.execute(select(RomaneioItem).where(
            RomaneioItem.company_id == company_id, RomaneioItem.marketplace == "shopee",
            RomaneioItem.order_id == row["order_id"], RomaneioItem.sku == row["sku"],
        ))).scalars().first()
        if item is None:
            physical = row["expects_physical_return"]
            item = RomaneioItem(company_id=company_id, **row,
                validation_status="pending" if physical else "not_applicable",
                lisa_status="awaiting" if physical else "not_applicable",
                source_types_json=json.dumps([parsed["source_type"]]), last_batch_id=batch.id)
            session.add(item)
            batch.imported_rows += 1
        else:
            sources = set(json.loads(item.source_types_json))
            sources.add(parsed["source_type"])
            item.source_types_json = json.dumps(sorted(sources))
            for key, value in row.items():
                if key in {"order_id", "sku", "expects_physical_return"}:
                    continue
                if key == "order_paid_amount" and value == 0 and item.order_paid_amount and item.order_paid_amount > 0:
                    continue
                if key in {"shopee_return_status", "order_paid_amount"} and "return_refund" in sources and parsed["source_type"] != "return_refund" and getattr(item, key):
                    continue
                if value is not None and value != "" and not (key in {"quantity", "returned_quantity"} and value == 0):
                    setattr(item, key, value)
            physical = expects_physical_return(sources, item.shopee_solution, item.shopee_return_status, item.cancellation_reason)
            if physical != item.expects_physical_return:
                if item.validated_at is None and item.validation_status in {"pending", "not_applicable"}:
                    item.validation_status = "pending" if physical else "not_applicable"
                if item.lisa_updated_at is None and item.lisa_status in {"awaiting", "not_applicable"}:
                    item.lisa_status = "awaiting" if physical else "not_applicable"
                item.expects_physical_return = physical
            item.last_batch_id = batch.id
            item.updated_at = utcnow()
            batch.updated_rows += 1
        await session.flush()
    return batch

# Queries and operational updates are always scoped to the current company.
import csv
import io
import os
from collections import Counter
from datetime import datetime, time, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException
from openpyxl import Workbook
from sqlalchemy import func, or_, select as sa_select
from .models import RomaneioEvidence

ALLOWED_EVIDENCE_MIME_TO_EXT = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf'}
ALLOWED_EVIDENCE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp', '.pdf'}
MAX_EVIDENCE_BYTES = 10 * 1024 * 1024
EVIDENCE_KINDS = {'buyer_photo', 'receiving_photo', 'dispute_evidence', 'other'}


def get_upload_root():
    backend = Path(__file__).resolve().parents[3]
    root = Path(os.environ.get('ROMANEIO_UPLOAD_DIR', backend / 'private_uploads' / 'romaneio')).resolve()
    if root.is_relative_to((backend / 'uploads').resolve()):
        raise RuntimeError('As evidências do Romaneio precisam de armazenamento privado.')
    return root


def batch_data(batch):
    return {**batch.model_dump(), 'skipped_summary': json.loads(batch.skipped_summary_json)}


def evidence_data(evidence):
    return {**evidence.model_dump(), 'download_url': f'/api/v1/romaneio/evidences/{evidence.id}/file'}


def item_data(item, count):
    reason = item.shopee_return_reason or item.cancellation_reason
    return {**item.model_dump(), 'shopee_return_reason': reason, 'source_types': json.loads(item.source_types_json),
            'effective_reason': item.revised_reason or reason or 'Não informado', 'evidence_count': count}


async def import_shopee_files(session, company_id, files, actor_id):
    # Serialize overlapping batches for this company before checking item identities.
    await session.execute(select(Company.id).where(Company.id == company_id).with_for_update())
    return [await import_shopee(session, company_id, filename, data, actor_id) for filename, data in files]


async def list_batches(session, company_id, limit=50):
    return (await session.execute(select(RomaneioImportBatch).where(RomaneioImportBatch.company_id == company_id).order_by(RomaneioImportBatch.created_at.desc(), RomaneioImportBatch.id.desc()).limit(limit))).scalars().all()


async def list_items(session, company_id, *, q=None, source_type=None, validation_status=None, lisa_status=None, expects_physical_return=None, has_evidence=None, reason=None, date_from=None, date_to=None, skip=0, limit=50):
    counts = sa_select(RomaneioEvidence.item_id, func.count(RomaneioEvidence.id).label('n')).where(RomaneioEvidence.company_id == company_id).group_by(RomaneioEvidence.item_id).subquery()
    n = func.coalesce(counts.c.n, 0)
    stmt = sa_select(RomaneioItem, n).outerjoin(counts, counts.c.item_id == RomaneioItem.id).where(RomaneioItem.company_id == company_id)
    if q:
        pattern = '%' + q.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'
        stmt = stmt.where(or_(*(getattr(RomaneioItem, c).ilike(pattern, escape='\\') for c in ('order_id', 'return_id', 'sku', 'parent_sku', 'product_name', 'outbound_tracking_code', 'return_tracking_code'))))
    if source_type:
        # JSON array elements are quoted, so partial source names do not match.
        source_pattern = json.dumps(source_type).replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')
        stmt = stmt.where(RomaneioItem.source_types_json.like('%' + source_pattern + '%', escape='\\'))
    if validation_status is not None: stmt = stmt.where(RomaneioItem.validation_status == validation_status)
    if lisa_status is not None: stmt = stmt.where(RomaneioItem.lisa_status == lisa_status)
    if expects_physical_return is not None: stmt = stmt.where(RomaneioItem.expects_physical_return == expects_physical_return)
    if has_evidence is not None: stmt = stmt.where(n > 0 if has_evidence else n == 0)
    if reason is not None: stmt = stmt.where(func.coalesce(func.nullif(RomaneioItem.revised_reason, ''), func.nullif(RomaneioItem.shopee_return_reason, ''), func.nullif(RomaneioItem.cancellation_reason, ''), 'Não informado') == reason)
    effective_date = func.coalesce(RomaneioItem.return_requested_at, RomaneioItem.shipped_at, RomaneioItem.order_created_at, RomaneioItem.created_at)
    if date_from: stmt = stmt.where(effective_date >= datetime.combine(date_from, time.min))
    if date_to: stmt = stmt.where(effective_date < datetime.combine(date_to + timedelta(days=1), time.min))
    total = (await session.execute(sa_select(func.count()).select_from(stmt.subquery()))).scalar_one()
    rows = (await session.execute(stmt.order_by(func.coalesce(RomaneioItem.return_requested_at, RomaneioItem.created_at).desc(), RomaneioItem.id.desc()).offset(skip).limit(limit))).all()
    return {'items': [item_data(item, count) for item, count in rows], 'total': total, 'skip': skip, 'limit': limit}


async def get_summary(session, company_id):
    result = await list_items(session, company_id, limit=None)
    items = result['items']
    reasons = {}
    for item in items:
        reason = item['effective_reason']
        entry = reasons.setdefault(reason, {'reason': reason, 'count': 0, 'physical_count': 0, 'total_refund_amount': 0})
        entry['count'] += 1
        entry['physical_count'] += int(item['expects_physical_return'])
        entry['total_refund_amount'] += item['refund_amount'] or 0
    physical = sum(i['expects_physical_return'] for i in items)
    return {'total_items': len(items), 'physical_return_count': physical, 'no_physical_return_count': len(items)-physical,
            'validation_counts': dict(Counter(i['validation_status'] for i in items)), 'lisa_counts': dict(Counter(i['lisa_status'] for i in items)),
            'with_evidence_count': sum(i['evidence_count'] > 0 for i in items),
            'without_evidence_physical_count': sum(i['expects_physical_return'] and not i['evidence_count'] for i in items),
            'total_refund_amount': sum(i['refund_amount'] or 0 for i in items),
            'reasons_breakdown': sorted(reasons.values(), key=lambda x: (-x['count'], x['reason']))}


async def _item(session, company_id, item_id):
    item = (await session.execute(select(RomaneioItem).where(RomaneioItem.company_id == company_id, RomaneioItem.id == item_id))).scalars().first()
    if item is None: raise HTTPException(404, 'Item não encontrado')
    return item


async def get_item_detail(session, company_id, item_id):
    item = await _item(session, company_id, item_id)
    evidences = (await session.execute(select(RomaneioEvidence).where(RomaneioEvidence.company_id == company_id, RomaneioEvidence.item_id == item_id).order_by(RomaneioEvidence.id.desc()))).scalars().all()
    return {**item_data(item, len(evidences)), 'evidences': [evidence_data(e) for e in evidences]}


async def update_item(session, company_id, item_id, payload, actor_id):
    item = await _item(session, company_id, item_id)
    changes = payload.model_dump(exclude_unset=True)
    if any(changes.get(k, 'absent') is None for k in ('validation_status', 'lisa_status')): raise HTTPException(422, 'Status não pode ser nulo')
    if changes.get('lisa_received_at') is not None and changes['lisa_received_at'].tzinfo is not None:
        changes['lisa_received_at'] = changes['lisa_received_at'].astimezone(timezone.utc).replace(tzinfo=None)
    for key, value in changes.items(): setattr(item, key, value)
    if 'validation_status' in changes:
        if changes['validation_status'] != 'pending': item.validated_by, item.validated_at = actor_id, utcnow()
        elif changes['validation_status'] == 'pending': item.validated_by, item.validated_at = None, None
    if changes.keys() & {'lisa_status', 'lisa_received_at', 'lisa_reference', 'lisa_notes'}: item.lisa_updated_by, item.lisa_updated_at = actor_id, utcnow()
    item.updated_at = utcnow()
    await session.flush()
    return item


async def add_evidence(session, company_id, item_id, *, filename, content_type, data, kind, caption, actor_id):
    await _item(session, company_id, item_id)
    if kind not in EVIDENCE_KINDS: raise HTTPException(422, 'Tipo de evidência inválido')
    if not data: raise HTTPException(400, 'Arquivo vazio')
    if len(data) > MAX_EVIDENCE_BYTES: raise HTTPException(413, 'Arquivo excede 10 MB')
    ext = Path(filename or '').suffix.lower()
    if ext not in ALLOWED_EVIDENCE_EXTENSIONS or content_type not in ALLOWED_EVIDENCE_MIME_TO_EXT or ('.jpg' if ext == '.jpeg' else ext) != ALLOWED_EVIDENCE_MIME_TO_EXT.get(content_type): raise HTTPException(400, 'Extensão ou tipo de arquivo inválido')
    directory = get_upload_root() / str(company_id)
    directory.mkdir(parents=True, exist_ok=True)
    name = uuid4().hex + ALLOWED_EVIDENCE_MIME_TO_EXT[content_type]
    (directory / name).write_bytes(data)
    evidence = RomaneioEvidence(company_id=company_id, item_id=item_id, kind=kind, file_name=Path(filename.replace('\\', '/')).name, stored_name=name, mime_type=content_type, size_bytes=len(data), caption=caption, uploaded_by=actor_id)
    session.add(evidence)
    try: await session.flush()
    except Exception:
        (directory / name).unlink(missing_ok=True)
        raise
    return evidence


async def _evidence(session, company_id, evidence_id):
    evidence = (await session.execute(select(RomaneioEvidence).where(RomaneioEvidence.company_id == company_id, RomaneioEvidence.id == evidence_id))).scalars().first()
    if evidence is None: raise HTTPException(404, 'Evidência não encontrada')
    return evidence


def _safe_path(company_id, evidence):
    root = (get_upload_root() / str(company_id)).resolve()
    path = (root / evidence.stored_name).resolve()
    if not path.is_relative_to(root) or path == root: raise HTTPException(404, 'Arquivo não encontrado')
    return path


async def get_evidence_file(session, company_id, evidence_id):
    evidence = await _evidence(session, company_id, evidence_id)
    path = _safe_path(company_id, evidence)
    if not path.is_file(): raise HTTPException(404, 'Arquivo não encontrado')
    return path, evidence


async def delete_evidence(session, company_id, evidence_id):
    evidence = await _evidence(session, company_id, evidence_id)
    await session.delete(evidence)
    return evidence


async def export_items(session, company_id, *, fmt='csv', **filters):
    result = await list_items(session, company_id, skip=0, limit=None, **filters)
    fields = ['order_id', 'return_id', 'sku', 'parent_sku', 'product_name', 'quantity', 'returned_quantity', 'source_types', 'expects_physical_return', 'effective_reason', 'validation_status', 'validation_notes', 'lisa_status', 'lisa_received_at', 'lisa_reference', 'lisa_notes', 'refund_amount', 'evidence_count']
    rows = [[', '.join(v) if isinstance(v, list) else v for v in (item.get(field) for field in fields)] for item in result['items']]
    if fmt == 'csv':
        output = io.StringIO(newline='')
        writer = csv.writer(output)
        writer.writerow(fields)
        for row in rows:
            writer.writerow("'" + v if isinstance(v, str) and v.lstrip().startswith(('=', '+', '-', '@')) else v for v in row)
        return output.getvalue().encode('utf-8-sig'), 'text/csv; charset=utf-8', 'romaneio.csv'
    if fmt == 'xlsx':
        book = Workbook(); sheet = book.active; sheet.append(fields)
        for row_number, row in enumerate(rows, start=2):
            for column, value in enumerate(row, start=1):
                cell = sheet.cell(row_number, column, value)
                if isinstance(value, str):
                    cell.data_type = 's'
        output = io.BytesIO(); book.save(output)
        return output.getvalue(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'romaneio.xlsx'
    raise HTTPException(422, 'Formato inválido')
