from typing import Any, Dict, List

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import run_sync_sqlmodel
from app.core.dependencies import get_tenant_db
from app.modules.inventory.abc_xyz_service import ABCXYZService

router = APIRouter()


@router.get("/abc-xyz-analysis", response_model=List[Dict[str, Any]])
async def get_abc_xyz_analysis(
    request: Request,
    months: int = Query(6, gt=0, le=24),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna a análise ABC/XYZ do inventário baseada nas vendas passadas.
    O eixo ABC é baseado na receita acumulada.
    O eixo XYZ é baseado no coeficiente de variação das vendas semanais.
    """
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session, lambda sync_s: ABCXYZService.calculate_abc_xyz(sync_s, months, company_id)
    )

