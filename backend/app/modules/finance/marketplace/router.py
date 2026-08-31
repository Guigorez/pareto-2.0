"""
Router FastAPI para o modulo de marketplaces.
Prefixo registrado em main.py: /api/v1/finance/marketplace
"""
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db
from app.modules.finance.access import require_finance_capability

from .schemas import (
    MARKETPLACE_CHOICES,
    ConsolidationConfirmRequest,
    ConsolidationConfirmResponse,
    ConsolidationCoverageResponse,
    ConsolidationPreviewResponse,
    GapReportResponse,
    MarketplaceSummaryItem,
    MarketplaceUploadListItem,
    MarketplaceUploadResponse,
)
from .services import MarketplaceService

router = APIRouter()

ALLOWED_EXTENSIONS = {".xlsx", ".xls", ".csv"}
MAX_FILE_SIZE = 20 * 1024 * 1024  # 20 MB


def _validate_marketplace(marketplace: str) -> str:
    if marketplace == "auto":
        return marketplace
    if marketplace not in MARKETPLACE_CHOICES:
        raise HTTPException(
            status_code=400,
            detail=f"Marketplace invalido: '{marketplace}'. Opcoes: {list(MARKETPLACE_CHOICES.keys())}",
        )
    return marketplace


@router.post("/upload/{marketplace}", response_model=MarketplaceUploadResponse)
async def upload_marketplace_file(
    request: Request,
    marketplace: str,
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Recebe uma planilha de marketplace, processa e persiste os resultados.
    Retorna as metricas calculadas e os registros individuais.
    """
    await require_finance_capability(request, session, "finance.marketplace_manage")
    _validate_marketplace(marketplace)

    filename = file.filename or "upload"
    import os
    ext = os.path.splitext(filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Extensao nao permitida: '{ext}'. Use: {', '.join(ALLOWED_EXTENSIONS)}",
        )

    # Le os bytes e valida tamanho
    file_bytes = await file.read()
    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail=f"Arquivo muito grande. Maximo: {MAX_FILE_SIZE // (1024*1024)} MB",
        )
    if len(file_bytes) == 0:
        raise HTTPException(status_code=400, detail="Arquivo vazio.")

    company_id: int = request.state.company["id"]
    company_slug: Optional[str] = request.state.company.get("slug")
    company_name: Optional[str] = request.state.company.get("name")

    try:
        result = await MarketplaceService.process_upload(
            session=session,
            file_bytes=file_bytes,
            filename=filename,
            marketplace=marketplace,
            company_id=company_id,
            company_slug=company_slug,
            company_name=company_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    return result


@router.get("/uploads", response_model=List[MarketplaceUploadListItem])
async def list_marketplace_uploads(
    request: Request,
    marketplace: Optional[str] = None,
    offset: int = 0,
    limit: int = 50,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Lista o historico de uploads de planilhas da empresa."""
    company_id: int = request.state.company["id"]

    if marketplace:
        _validate_marketplace(marketplace)

    return await MarketplaceService.list_uploads(
        session=session,
        company_id=company_id,
        marketplace=marketplace,
        offset=offset,
        limit=limit,
    )


@router.get("/uploads/{upload_id}", response_model=MarketplaceUploadResponse)
async def get_marketplace_upload(
    request: Request,
    upload_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Retorna detalhes completos de um upload, incluindo todos os registros."""
    company_id: int = request.state.company["id"]

    result = await MarketplaceService.get_upload(
        session=session,
        upload_id=upload_id,
        company_id=company_id,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Upload nao encontrado.")

    return result


@router.delete("/uploads/{upload_id}")
async def delete_marketplace_upload(
    request: Request,
    upload_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Remove um upload e todos os registros associados."""
    await require_finance_capability(request, session, "finance.marketplace_manage")
    company_id: int = request.state.company["id"]

    deleted = await MarketplaceService.delete_upload(
        session=session,
        upload_id=upload_id,
        company_id=company_id,
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Upload nao encontrado.")

    return {"message": "Upload removido com sucesso."}


@router.get("/summary", response_model=List[MarketplaceSummaryItem])
async def get_marketplace_summary(
    request: Request,
    mes: Optional[str] = None,
    ano: Optional[int] = None,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Retorna resumo financeiro agregado por marketplace. Filtros opcionais: mes (ex: 'Fevereiro'), ano (ex: 2026)."""
    company_id: int = request.state.company["id"]

    return await MarketplaceService.get_summary(
        session=session,
        company_id=company_id,
        mes=mes,
        ano=ano,
    )


@router.get("/uploads/{upload_id}/consolidation-preview", response_model=ConsolidationPreviewResponse)
async def get_consolidation_preview(
    request: Request,
    upload_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna o preview de consolidacao: quais pedidos do ERP foram encontrados na planilha
    do marketplace (matched), quais nao foram encontrados (ghost sale candidates),
    e quais linhas da planilha nao tem pedido no ERP (unmatched records).

    O usuario deve revisar o resultado antes de confirmar via POST /consolidation-confirm.
    """
    company_id: int = request.state.company["id"]

    try:
        return await MarketplaceService.get_consolidation_preview(
            session=session,
            upload_id=upload_id,
            company_id=company_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/consolidation-confirm", response_model=ConsolidationConfirmResponse)
async def confirm_consolidation(
    request: Request,
    payload: ConsolidationConfirmRequest,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Confirma a consolidacao: grava real_freight nas vendas aceitas e real_commission
    nos itens correspondentes. Opcionalmente marca vendas fantasma como canceladas.

    O usuario controla quais matches aceitar (accepted_match_ids) e quais vendas
    marcar como canceladas (cancel_sale_ids).
    """
    await require_finance_capability(request, session, "finance.marketplace_confirm")
    company_id: int = request.state.company["id"]

    try:
        return await MarketplaceService.confirm_consolidation(
            session=session,
            payload=payload,
            company_id=company_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/coverage", response_model=ConsolidationCoverageResponse)
async def get_consolidation_coverage(
    request: Request,
    start_date: date = Query(..., description="Data inicial (YYYY-MM-DD)"),
    end_date: date = Query(..., description="Data final (YYYY-MM-DD)"),
    marketplace: Optional[str] = Query(None, description="Filtrar por marketplace (slug)"),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna a cobertura de consolidacao para o periodo:
    quantos % da receita ja tem frete/comissao reais vs estimados.
    """
    company_id: int = request.state.company["id"]

    if marketplace:
        _validate_marketplace(marketplace)

    return await MarketplaceService.get_coverage(
        session=session,
        company_id=company_id,
        start_date=start_date,
        end_date=end_date,
        marketplace=marketplace,
    )


@router.get("/gap-report", response_model=GapReportResponse)
async def get_gap_report(
    request: Request,
    marketplace: str = Query(..., description="Marketplace slug (ex: shopee)"),
    start_date: date = Query(..., description="Data inicial (YYYY-MM-DD)"),
    end_date: date = Query(..., description="Data final (YYYY-MM-DD)"),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna pedidos do ERP que NAO foram consolidados no periodo.
    Util para identificar pedidos em transito ou ausentes na planilha do marketplace.
    """
    company_id: int = request.state.company["id"]
    _validate_marketplace(marketplace)

    return await MarketplaceService.get_gap_report(
        session=session,
        company_id=company_id,
        start_date=start_date,
        end_date=end_date,
        marketplace=marketplace,
    )
