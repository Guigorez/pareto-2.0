from typing import Any, Dict, List

from fastapi import APIRouter, Depends, Query, Request

from sqlmodel import Session

from app.core.dependencies import get_tenant_db_sync
from app.modules.inventory.abc_xyz_service import ABCXYZService

router = APIRouter()

@router.get("/abc-xyz-analysis", response_model=List[Dict[str, Any]])
def get_abc_xyz_analysis(
    request: Request,
    months: int = Query(6, gt=0, le=24),
    session: Session = Depends(get_tenant_db_sync)
):
    """
    Retorna a análise ABC/XYZ do inventário baseada nas vendas passadas.
    O eixo ABC é baseado na receita acumulada.
    O eixo XYZ é baseado no coeficiente de variação das vendas semanais.
    """
    company_id = request.state.company["id"]
    return ABCXYZService.calculate_abc_xyz(session, months, company_id)

