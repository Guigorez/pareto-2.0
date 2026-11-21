"""
Nala API Router
===============
Exposes endpoints for Nala AI (Purchases, Import Operations & Supply Chain).
"""

from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db
from app.modules.nala.service import NalaService

router = APIRouter(prefix="/nala", tags=["Nala AI - Compras & Importações"])


@router.get("/status")
def get_nala_status(request: Request):
    """
    Retorna o status operacional da Nala AI e modelos configurados.
    """
    from app.core.config import settings
    has_key = bool(settings.NALA_OPENROUTER_API_KEY or settings.OPENROUTER_API_KEY)

    return {
        "status": "operational",
        "orchestrator": "Nala AI",
        "role": "Head de Compras & COMEX",
        "ai_engine": "Gemini 3.8 Flash",
        "provider_configured": has_key,
        "specialist_agents": [
            {"name": "Agente de Importação & COMEX", "domain": "Auditoria de Operações e Contêineres", "status": "active"},
            {"name": "Agente de Reposição & S&OP", "domain": "Planejamento de Compras & Prevenção de Ruptura", "status": "active"},
            {"name": "Agente de Otimização de Carga (S&OP)", "domain": "Decisão de Contêiner Full vs Compartilhado", "status": "active"},
        ],
    }


@router.get("/operations/{operation_id}/insights")
async def get_operation_insights(
    request: Request,
    operation_id: int,
    force_refresh: bool = Query(False, description="Força reanálise com Gemini 3.8 Flash"),
    session: AsyncSession = Depends(get_tenant_db),
) -> Dict[str, Any]:
    """
    Gera parecer executivo de COMEX para um processo de importação específico.
    Audita aproveitamento cúbico (CBM), custos FOB/Frete, impostos NCM e lead times.
    """
    company_id = request.state.company["id"]
    return await NalaService.get_or_generate_operation_audit(
        session=session,
        company_id=company_id,
        operation_id=operation_id,
        force_refresh=force_refresh,
    )


@router.get("/procurement/suggestions")
async def get_procurement_suggestions(
    request: Request,
    year: Optional[int] = Query(None, description="Ano do ciclo (ex: 2026)"),
    month: Optional[int] = Query(None, description="Mês do ciclo (ex: 8)"),
    force_refresh: bool = Query(False, description="Força reanálise com Gemini 3.8 Flash"),
    session: AsyncSession = Depends(get_tenant_db),
) -> Dict[str, Any]:
    """
    Gera sugestões estratégicas de compra e reposição para prevenir rupturas.
    """
    company_id = request.state.company["id"]
    return await NalaService.get_or_generate_procurement_suggestions(
        session=session,
        company_id=company_id,
        year=year,
        month=month,
        force_refresh=force_refresh,
    )


@router.get("/planning/analysis")
async def get_planning_analysis(
    request: Request,
    year: Optional[int] = Query(None, description="Ano do ciclo (ex: 2026)"),
    month: Optional[int] = Query(None, description="Mês do ciclo (ex: 8)"),
    force_refresh: bool = Query(False, description="Força reanálise com Gemini 3.8 Flash"),
    session: AsyncSession = Depends(get_tenant_db),
) -> Dict[str, Any]:
    """
    Gera o plano estratégico de compras e otimização de contêineres (Full FCL vs Mix FCL)
    baseado em CBM do catálogo, giro de vendas real e lead time internacional.
    """
    company_id = request.state.company["id"]
    return await NalaService.get_or_generate_planning_analysis(
        session=session,
        company_id=company_id,
        year=year,
        month=month,
        force_refresh=force_refresh,
    )


@router.get("/planning/sop-matrix-analysis")
async def get_sop_matrix_analysis(
    request: Request,
    sheet_id: int = Query(..., description="ID da família S&OP"),
    force_refresh: bool = Query(False, description="Força reanálise com Gemini 3.8 Flash"),
    session: AsyncSession = Depends(get_tenant_db),
) -> Dict[str, Any]:
    """
    Analisa a matriz S&OP mês a mês para uma família de produtos específica.
    Retorna a lista de células/colunas modificadas e o relatório explicativo de decisões.
    """
    company_id = request.state.company["id"]
    return await NalaService.get_or_generate_sop_matrix_analysis(
        session=session,
        company_id=company_id,
        sheet_id=sheet_id,
        force_refresh=force_refresh,
    )


@router.post("/planning/sop-matrix-analysis")
async def post_sop_matrix_analysis(
    request: Request,
    body: Dict[str, Any],
    session: AsyncSession = Depends(get_tenant_db),
) -> Dict[str, Any]:
    """
    Analisa a matriz S&OP mês a mês com base nos dados atuais da tabela do cliente (incluindo edições em tela).
    Retorna a lista de células/colunas modificadas e o relatório explicativo de decisões.
    """
    company_id = request.state.company["id"]
    sheet_id = body.get("sheet_id")
    if not sheet_id:
        raise HTTPException(status_code=400, detail="sheet_id é obrigatório")
    client_rows = body.get("matrix_rows")
    force_refresh = body.get("force_refresh", False)

    return await NalaService.get_or_generate_sop_matrix_analysis(
        session=session,
        company_id=company_id,
        sheet_id=sheet_id,
        client_rows=client_rows,
        force_refresh=force_refresh,
    )

