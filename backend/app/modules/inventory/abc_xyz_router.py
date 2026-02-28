from typing import Any, Dict, List

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app.core.database import get_session
from app.modules.inventory.abc_xyz_service import ABCXYZService

router = APIRouter()

@router.get("/abc-xyz-analysis", response_model=List[Dict[str, Any]])
async def get_abc_xyz_analysis(
    months: int = Query(6, gt=0, le=24),
    session: Session = Depends(get_session)
):
    """
    Retorna a análise ABC/XYZ do inventário baseada nas vendas passadas.
    O eixo ABC é baseado na receita acumulada.
    O eixo XYZ é baseado no coeficiente de variação das vendas semanais.
    """
    return ABCXYZService.calculate_abc_xyz(session, months)
