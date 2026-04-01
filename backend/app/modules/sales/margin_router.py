from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Request
from sqlmodel import Session

from app.core.dependencies import get_tenant_db_sync
from app.modules.sales.margin_service import MarginAnalyticsService
from app.modules.sales.product_filters import is_animoshop_company
from app.modules.sales.schemas import ProductMarginAnalysis

router = APIRouter()

@router.get("/margin-analysis", response_model=List[ProductMarginAnalysis])
def get_margin_analysis(
    request: Request,
    start_date: Optional[date] = Query(None, description="Data inicial (Opcional, ex: 2024-01-01)"),
    end_date: Optional[date] = Query(None, description="Data final (Opcional, ex: 2024-12-31)"),
    exclude_air_fryer: bool = Query(False),
    session: Session = Depends(get_tenant_db_sync),
):
    """
    Retorna a tabela de Margem Real por Produto.
    Cruza o custo CIF médio (das operações de importação) com a média dos preços de venda reais no período.
    Classifica os produtos em Quadrantes da Matriz de Decisão.
    """
    results = MarginAnalyticsService.calculate_margin_analysis(
        session=session,
        start_date=start_date,
        end_date=end_date,
        company_id=request.state.company["id"],
        exclude_air_fryer=exclude_air_fryer and is_animoshop_company(request.state.company),
    )
    return results
