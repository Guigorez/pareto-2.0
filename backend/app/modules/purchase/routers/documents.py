import shutil
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    File as FastAPIFile,
    HTTPException,
    Request,
    UploadFile,
)
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import get_tenant_db as get_async_session
from app.core.time import utcnow
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.purchase.access import require_procurement_capability
from app.modules.purchase.models import (
    ImportOperation,
    OperationDefinitiveCost,
    OperationDocument,
    PurchaseOrder,
)
from app.modules.purchase.service import recalculate_operation

router = APIRouter(tags=["Purchase Operation Documents & Costs"])

PURCHASE_UPLOAD_DIR = Path("uploads/purchase")
PURCHASE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _validate_document_filename(raw_filename: str | None) -> str:
    original = raw_filename or "upload"
    if ".." in original or "/" in original or "\\" in original:
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")
    safe_name = Path(original).name
    if not safe_name or safe_name in {".", ".."}:
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")
    return safe_name


def _resolve_document_path(filename: str) -> Path:
    safe_name = _validate_document_filename(filename)
    resolved_base = PURCHASE_UPLOAD_DIR.resolve()
    file_path = (PURCHASE_UPLOAD_DIR / safe_name).resolve()
    if not file_path.is_relative_to(resolved_base):
        raise HTTPException(status_code=400, detail="Caminho de arquivo inválido.")
    return file_path


from ._common import require_company_operation


async def _require_company_operation(
    db: AsyncSession,
    operation_id: int,
    company_id: int,
) -> ImportOperation:
    return await require_company_operation(
        db,
        operation_id,
        company_id,
        not_found_detail="Operação não encontrada.",
    )


# --- Definitive Costs ---

@router.get("/{operation_id}/definitive-costs")
async def get_definitive_costs(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    await _require_company_operation(db, operation_id, request.state.company["id"])
    stmt = select(OperationDefinitiveCost).where(
        OperationDefinitiveCost.operation_id == operation_id
    )
    result = await db.execute(stmt)
    costs = result.scalars().first()
    if not costs:
        return OperationDefinitiveCost(operation_id=operation_id).model_dump()
    return costs


@router.put("/{operation_id}/definitive-costs")
async def upsert_definitive_costs(
    operation_id: int,
    body: dict,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    await require_procurement_capability(request, db, "procurement.taxes_manage")
    await _require_company_operation(db, operation_id, request.state.company["id"])
    stmt = select(OperationDefinitiveCost).where(
        OperationDefinitiveCost.operation_id == operation_id
    )
    result = await db.execute(stmt)
    costs = result.scalars().first()
    before_fields = sorted(body.keys())

    if costs:
        for key, value in body.items():
            if hasattr(costs, key) and key not in ("id", "operation_id"):
                setattr(costs, key, value)
    else:
        costs = OperationDefinitiveCost(
            operation_id=operation_id,
            **{k: v for k, v in body.items() if k not in ("id", "operation_id")},
        )
        db.add(costs)

    await db.flush()

    container_result = await db.execute(
        select(PurchaseOrder.id).where(PurchaseOrder.operation_id == operation_id)
    )
    container_ids = container_result.scalars().all()
    await recalculate_operation(db, operation_id, commit=False)

    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.definitive_costs_updated",
        entity_type="operation_definitive_cost",
        entity_id=costs.id,
        entity_label_snapshot=str(operation_id),
        changes={
            "fields": before_fields,
            "operation_id": operation_id,
            "recalculated_containers": len(container_ids),
        },
        **audit_request_context(request),
    )

    await db.commit()
    await db.refresh(costs)
    return costs


# --- Document Uploads ---

@router.get("/{operation_id}/documents")
async def list_documents(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    await _require_company_operation(db, operation_id, request.state.company["id"])
    stmt = (
        select(OperationDocument)
        .where(OperationDocument.operation_id == operation_id)
        .order_by(OperationDocument.uploaded_at.desc())
    )
    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/{operation_id}/documents/upload")
async def upload_document(
    operation_id: int,
    doc_type: str,
    request: Request,
    file: UploadFile = FastAPIFile(...),
    db: AsyncSession = Depends(get_async_session),
):
    await require_procurement_capability(request, db, "procurement.documents_manage")
    await _require_company_operation(db, operation_id, request.state.company["id"])
    safe_filename = _validate_document_filename(file.filename)
    timestamp = int(utcnow().timestamp())
    safe_name = f"{timestamp}_{safe_filename}"
    file_path = _resolve_document_path(safe_name)

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    doc = OperationDocument(
        operation_id=operation_id,
        doc_type=doc_type,
        file_name=safe_filename,
        file_url=f"{settings.API_V1_STR}/purchase/operations/documents/file/{safe_name}",
    )
    db.add(doc)
    await db.flush()
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.operation_document_uploaded",
        entity_type="operation_document",
        entity_id=doc.id,
        entity_label_snapshot=doc.file_name,
        changes={
            "operation_id": operation_id,
            "doc_type": doc_type,
            "file_name": doc.file_name,
        },
        **audit_request_context(request),
    )
    await db.commit()
    await db.refresh(doc)
    return doc


@router.get("/documents/file/{filename}")
async def serve_document(
    filename: str,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    safe_filename = _validate_document_filename(filename)
    result = await db.execute(
        select(OperationDocument)
        .join(ImportOperation, OperationDocument.operation_id == ImportOperation.id)
        .where(
            OperationDocument.file_url.like(f"%/{safe_filename}"),
            ImportOperation.company_id == request.state.company["id"],
        )
    )
    if not result.scalars().first():
        raise HTTPException(status_code=404, detail="File not found")
    file_path = _resolve_document_path(safe_filename)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)


@router.delete("/documents/{document_id}")
async def delete_document(
    document_id: int,
    request: Request,
    db: AsyncSession = Depends(get_async_session),
):
    await require_procurement_capability(request, db, "procurement.documents_manage")
    result = await db.execute(
        select(OperationDocument)
        .join(ImportOperation, OperationDocument.operation_id == ImportOperation.id)
        .where(
            OperationDocument.id == document_id,
            ImportOperation.company_id == request.state.company["id"],
        )
    )
    doc = result.scalars().first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # Try to delete from disk
    try:
        fname = _validate_document_filename(doc.file_url.split("/")[-1])
        fpath = _resolve_document_path(fname)
        if fpath.exists():
            fpath.unlink()
    except Exception:
        pass

    await db.delete(doc)
    record_audit_event(
        db,
        company_id=request.state.company["id"],
        action="purchase.operation_document_deleted",
        entity_type="operation_document",
        entity_id=document_id,
        entity_label_snapshot=doc.file_name,
        changes={
            "operation_id": doc.operation_id,
            "file_name": doc.file_name,
            "doc_type": doc.doc_type,
        },
        **audit_request_context(request),
    )
    await db.commit()
    return {"ok": True}
