from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db
from app.modules.finance.access import require_finance_capability

from .schemas import (
    LisaLogApplyRequest,
    LisaLogApplyResponse,
    LisaLogExportRequest,
    LisaLogUploadListItem,
    LisaLogUploadResponse,
    LisaLogUnitRatesResponse,
)
from .services import LisaLogService

router = APIRouter()

ALLOWED_EXTENSIONS = {".pdf"}
MAX_FILE_SIZE = 15 * 1024 * 1024


@router.post("/upload", response_model=LisaLogUploadResponse)
async def upload_lisalog_extract(
    request: Request,
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_finance_capability(request, session, "finance.lisalog_manage")
    filename = file.filename or "extrato.pdf"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Apenas arquivos PDF sao permitidos.")

    file_bytes = await file.read()
    if len(file_bytes) == 0:
        raise HTTPException(status_code=400, detail="Arquivo vazio.")
    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="Arquivo excede 15MB.")

    company_id = request.state.company["id"]
    try:
        return await LisaLogService.process_upload(
            session=session,
            company_id=company_id,
            filename=filename,
            file_bytes=file_bytes,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.get("/uploads", response_model=List[LisaLogUploadListItem])
async def list_lisalog_uploads(
    request: Request,
    offset: int = 0,
    limit: int = 20,
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    return await LisaLogService.list_uploads(
        session=session,
        company_id=company_id,
        offset=offset,
        limit=limit,
    )


@router.get("/uploads/{upload_id}", response_model=LisaLogUploadResponse)
async def get_lisalog_upload(
    request: Request,
    upload_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    try:
        return await LisaLogService.get_upload(session, company_id, upload_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/uploads/{upload_id}/apply", response_model=LisaLogApplyResponse)
async def apply_lisalog_upload(
    request: Request,
    upload_id: int,
    payload: LisaLogApplyRequest,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_finance_capability(request, session, "finance.lisalog_manage")
    company_id = request.state.company["id"]
    try:
        return await LisaLogService.apply_to_postings(
            session=session,
            company_id=company_id,
            upload_id=upload_id,
            payload=payload,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/uploads/{upload_id}/unit-rates", response_model=LisaLogUnitRatesResponse)
async def get_lisalog_unit_rates(
    request: Request,
    upload_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    try:
        return await LisaLogService.extract_unit_rates(
            session=session,
            company_id=company_id,
            upload_id=upload_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

@router.post("/uploads/{upload_id}/export-xlsx")
async def export_lisalog_upload_xlsx(
    request: Request,
    upload_id: int,
    payload: LisaLogExportRequest,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_finance_capability(request, session, "finance.lisalog_export")
    company_id = request.state.company["id"]
    try:
        file_bytes, filename = await LisaLogService.export_excel(
            session=session,
            company_id=company_id,
            upload_id=upload_id,
            payload=payload,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    headers = {"Content-Disposition": f'attachment; filename="{filename}"'}
    return StreamingResponse(
        iter([file_bytes]),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers,
    )
