from datetime import date
from decimal import Decimal
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import get_tenant_db as get_async_session
from app.core.time import utcnow

from ..access import require_finance_capability
from ..boleto_parser import (
    extrair_dados_boleto_de_imagem,
    extrair_dados_boleto_de_pdf,
)
from ..schemas import Attachment, BoletoData, BoletoParseResponse

router = APIRouter()

UPLOAD_DIR = Path("uploads/finance")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _validate_filename(raw_filename: str | None) -> str:
    original = raw_filename or "upload"
    if ".." in original or "/" in original or "\\" in original:
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")
    safe_name = Path(original).name
    if not safe_name or safe_name in {".", ".."}:
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")
    return safe_name


def _resolve_file_path(base_dir: Path, filename: str) -> Path:
    safe_name = _validate_filename(filename)
    resolved_base = base_dir.resolve()
    file_path = (base_dir / safe_name).resolve()
    if not file_path.is_relative_to(resolved_base):
        raise HTTPException(status_code=400, detail="Caminho de arquivo inválido.")
    return file_path


@router.post("/upload", response_model=Attachment)
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_async_session),
):
    await require_finance_capability(request, session, "finance.manage")
    company_id = request.state.company["id"]

    # M4: Validation
    MAX_SIZE = 5 * 1024 * 1024  # 5MB
    ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}

    safe_filename = _validate_filename(file.filename)
    ext = Path(safe_filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Extensão não permitida. Use: {', '.join(ALLOWED_EXTENSIONS)}",
        )

    # M2: Isolate by company
    company_dir = UPLOAD_DIR / str(company_id)
    company_dir.mkdir(parents=True, exist_ok=True)

    timestamp = int(utcnow().timestamp())
    filename = f"{timestamp}_{safe_filename}"
    file_path = _resolve_file_path(company_dir, filename)

    content_bytes = await file.read()
    if len(content_bytes) > MAX_SIZE:
        raise HTTPException(status_code=400, detail="Arquivo muito grande (máx 5MB)")

    with open(file_path, "wb") as buffer:
        buffer.write(content_bytes)

    return Attachment(
        name=safe_filename,
        url=f"{settings.API_V1_STR}/finance/uploads/{company_id}/{filename}",
    )


@router.post("/parse-boleto", response_model=BoletoParseResponse)
@router.post("/boletos/parse", response_model=BoletoParseResponse)
async def parse_boleto(
    request: Request,
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_async_session),
):
    await require_finance_capability(request, session, "finance.boleto_parse")
    company_id = request.state.company["id"]

    MAX_SIZE = 5 * 1024 * 1024  # 5MB
    ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}

    safe_filename = _validate_filename(file.filename)
    ext = Path(safe_filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Extensão não permitida. Use: {', '.join(ALLOWED_EXTENSIONS)}",
        )

    company_dir = UPLOAD_DIR / str(company_id)
    company_dir.mkdir(parents=True, exist_ok=True)

    timestamp = int(utcnow().timestamp())
    filename = f"{timestamp}_{safe_filename}"
    file_path = _resolve_file_path(company_dir, filename)

    content_bytes = bytearray()
    size = 0
    with open(file_path, "wb") as buffer:
        while chunk := await file.read(8192):
            size += len(chunk)
            if size > MAX_SIZE:
                buffer.close()
                file_path.unlink()
                raise HTTPException(status_code=400, detail="Arquivo muito grande (máx 5MB)")
            buffer.write(chunk)
            content_bytes.extend(chunk)

    attachment = Attachment(
        name=safe_filename,
        url=f"{settings.API_V1_STR}/finance/uploads/{company_id}/{filename}",
    )

    import asyncio

    parsed_boleto_dict = None
    if ext == ".pdf":
        try:
            parsed_boleto_dict = await asyncio.to_thread(extrair_dados_boleto_de_pdf, bytes(content_bytes))
        except Exception:
            parsed_boleto_dict = None
    elif ext in {".png", ".jpg", ".jpeg"}:
        try:
            parsed_boleto_dict = await asyncio.to_thread(extrair_dados_boleto_de_imagem, bytes(content_bytes))
        except Exception:
            parsed_boleto_dict = None

    if parsed_boleto_dict:
        boleto_data = BoletoData(
            type=parsed_boleto_dict["type"],
            barcode=parsed_boleto_dict["barcode"],
            barcode_formatted=parsed_boleto_dict["barcode_formatted"],
            barcode_44=parsed_boleto_dict.get("barcode_44"),
            bank_code=parsed_boleto_dict.get("bank_code"),
            bank_name=parsed_boleto_dict.get("bank_name"),
            due_date=date.fromisoformat(parsed_boleto_dict["due_date"]) if parsed_boleto_dict.get("due_date") else None,
            amount=Decimal(str(parsed_boleto_dict.get("amount", 0.0))),
            beneficiary=parsed_boleto_dict.get("beneficiary"),
            cnpj=parsed_boleto_dict.get("cnpj"),
            payer_name=parsed_boleto_dict.get("payer_name"),
            payer_cnpj=parsed_boleto_dict.get("payer_cnpj"),
            is_valid=parsed_boleto_dict.get("is_valid", True),
        )
        return BoletoParseResponse(
            success=True,
            message="Boleto identificado e decodificado com sucesso.",
            attachment=attachment,
            boleto=boleto_data,
        )

    return BoletoParseResponse(
        success=True,
        message="Arquivo anexado com sucesso (nenhum código de barras identificado automaticamente).",
        attachment=attachment,
        boleto=None,
    )


@router.get("/uploads/{company_id}/{filename}")
async def get_uploaded_file(company_id: int, filename: str, request: Request):
    # Security check: User must be in that company
    user_company_id = request.state.company["id"]
    if user_company_id != company_id:
        raise HTTPException(status_code=403, detail="Acesso negado a este arquivo")

    company_dir = UPLOAD_DIR / str(company_id)
    file_path = _resolve_file_path(company_dir, filename)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)
